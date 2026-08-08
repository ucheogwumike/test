import React from 'react';
import GooglePaySvg from '../../assets/google-pay-mark_800.svg';

// Crop out the wide clear-space margin baked into the source asset's
// 0 0 1094 742 viewBox — the pill itself only spans roughly x:150-942, y:150-590.
const CROPPED_VIEW_BOX = '150 150 800 440';
const ASPECT_RATIO = 800 / 440;

interface GooglePayMarkProps {
  height?: number;
}

export default function GooglePayMark({ height = 12 }: GooglePayMarkProps) {
  return <GooglePaySvg viewBox={CROPPED_VIEW_BOX} width={height * ASPECT_RATIO} height={height} />;
}
