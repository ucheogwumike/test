import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { referralApi } from '../../api/account';
import type { ReferralValidation, ReferralRedemption } from '../../types/api';

interface ReferralState {
  /** The code entered on the pre-paywall referral screen, once confirmed valid.
   *  Cleared after a redeem attempt (success or failure) so it's never resent. */
  code: string | null;
  partnerName: string | null;
  validateLoading: boolean;
  validateError: string | null;
  redeemLoading: boolean;
  redeemMessage: string | null;
  redeemError: string | null;
}

const initialState: ReferralState = {
  code: null,
  partnerName: null,
  validateLoading: false,
  validateError: null,
  redeemLoading: false,
  redeemMessage: null,
  redeemError: null,
};

// Checked on the referral-code onboarding screen, before checkout — confirms
// the code is real (and whose) without redeeming it yet.
export const validateReferralCode = createAsyncThunk<ReferralValidation & { code: string }, string>(
  'referral/validate',
  async (code, { rejectWithValue }) => {
    try {
      const { data } = await referralApi.validate(code);
      if (!data.data?.valid) return rejectWithValue(data.message || "That referral code doesn't look right.");
      return { ...data.data, code };
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? "That referral code doesn't look right.");
    }
  },
);

// Fired once the user has an active subscription (see PaywallScreen's
// enterApp()) for whichever code was confirmed via validateReferralCode above.
// No-ops when there's nothing to redeem.
export const redeemReferralCode = createAsyncThunk<ReferralRedemption | null, void>(
  'referral/redeem',
  async (_, { getState, rejectWithValue }) => {
    const code = (getState() as { referral: ReferralState }).referral.code;
    if (!code) return null;
    try {
      const { data } = await referralApi.redeem(code);
      if (!data.success) return rejectWithValue(data.message || 'Could not redeem referral code');
      return data.data ?? null;
    } catch (e: any) {
      return rejectWithValue(e.response?.data?.message ?? 'Could not redeem referral code');
    }
  },
);

const referralSlice = createSlice({
  name: 'referral',
  initialState,
  reducers: {
    clearReferralCode: (state) => {
      state.code = null;
      state.partnerName = null;
      state.validateError = null;
    },
  },
  extraReducers: (b) => {
    b.addCase(validateReferralCode.pending,   (s) => { s.validateLoading = true;  s.validateError = null; })
     .addCase(validateReferralCode.fulfilled, (s, a: PayloadAction<ReferralValidation & { code: string }>) => {
       s.validateLoading = false;
       s.code = a.payload.code;
       s.partnerName = a.payload.partnerName;
     })
     .addCase(validateReferralCode.rejected,  (s, a) => { s.validateLoading = false; s.validateError = a.payload as string; })

     .addCase(redeemReferralCode.pending,   (s) => { s.redeemLoading = true;  s.redeemError = null; })
     .addCase(redeemReferralCode.fulfilled, (s, a) => {
       s.redeemLoading = false;
       s.redeemMessage = a.payload?.partnerName ? `Referral applied — ${a.payload.partnerName}` : null;
       // Consumed — clear so a remount/retry never resends the same code.
       s.code = null;
       s.partnerName = null;
     })
     .addCase(redeemReferralCode.rejected,  (s, a) => {
       s.redeemLoading = false;
       s.redeemError = a.payload as string;
       // Consumed either way — a rejected redeem (invalid/self/already-redeemed)
       // should never be retried silently on a later app entry.
       s.code = null;
       s.partnerName = null;
     });
  },
});

export const { clearReferralCode } = referralSlice.actions;
export default referralSlice.reducer;
