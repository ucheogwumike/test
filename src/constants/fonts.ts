export const Figtree = {
  Regular:  'Figtree_400Regular',
  Medium:   'Figtree_500Medium',
  SemiBold: 'Figtree_600SemiBold',
  Bold:     'Figtree_700Bold',
} as const;

export const CormorantGaramond = {
  MediumItalic:    'CormorantGaramond_500MediumItalic',
  SemiBoldItalic:  'CormorantGaramond_600SemiBoldItalic',
  Bold:            'CormorantGaramond_700Bold',
} as const;

export const FIGTREE_CORMORANT_FONTS = {
  [Figtree.Regular]:  require('../../assets/fonts/Figtree-400.ttf'),
  [Figtree.Medium]:   require('../../assets/fonts/Figtree-500.ttf'),
  [Figtree.SemiBold]: require('../../assets/fonts/Figtree-600.ttf'),
  [Figtree.Bold]:     require('../../assets/fonts/Figtree-700.ttf'),
  [CormorantGaramond.MediumItalic]:   require('../../assets/fonts/CormorantGaramond-500-italic.ttf'),
  [CormorantGaramond.SemiBoldItalic]: require('../../assets/fonts/CormorantGaramond-600-italic.ttf'),
  [CormorantGaramond.Bold]:           require('../../assets/fonts/CormorantGaramond-700.ttf'),
};

// Welcome/intro screens (ported verbatim from Replit) reference this single
// unweighted key directly as a literal font family string, rather than going
// through the CanelaText.* family — same underlying file as CanelaText.Medium.
export const WELCOME_FONTS = {
  CanelaTextMedium: require('../../assets/fonts/CanelaText-Medium-Trial.otf'),
};

export const Archivo = {
  Regular:  'Archivo_400Regular',
  Medium:   'Archivo_500Medium',
  SemiBold: 'Archivo_600SemiBold',
  Bold:     'Archivo_700Bold',
} as const;

export const Canela = {
  Thin:              'Canela-Thin',
  ThinItalic:        'Canela-ThinItalic',
  Light:             'Canela-Light',
  LightItalic:       'Canela-LightItalic',
  Regular:           'Canela-Regular',
  RegularItalic:     'Canela-RegularItalic',
  Medium:            'Canela-Medium',
  MediumItalic:      'Canela-MediumItalic',
  Bold:              'Canela-Bold',
  BoldItalic:        'Canela-BoldItalic',
  Black:             'Canela-Black',
  BlackItalic:       'Canela-BlackItalic',
} as const;

export const CanelaText = {
  Thin:              'CanelaText-Thin',
  ThinItalic:        'CanelaText-ThinItalic',
  Light:             'CanelaText-Light',
  LightItalic:       'CanelaText-LightItalic',
  Regular:           'CanelaText-Regular',
  RegularItalic:     'CanelaText-RegularItalic',
  Medium:            'CanelaText-Medium',
  MediumItalic:      'CanelaText-MediumItalic',
  Bold:              'CanelaText-Bold',
  BoldItalic:        'CanelaText-BoldItalic',
  Black:             'CanelaText-Black',
  BlackItalic:       'CanelaText-BlackItalic',
} as const;

export const CanelaCondensed = {
  Thin:              'CanelaCondensed-Thin',
  ThinItalic:        'CanelaCondensed-ThinItalic',
  Light:             'CanelaCondensed-Light',
  LightItalic:       'CanelaCondensed-LightItalic',
  Regular:           'CanelaCondensed-Regular',
  RegularItalic:     'CanelaCondensed-RegularItalic',
  Medium:            'CanelaCondensed-Medium',
  MediumItalic:      'CanelaCondensed-MediumItalic',
  Bold:              'CanelaCondensed-Bold',
  BoldItalic:        'CanelaCondensed-BoldItalic',
  Black:             'CanelaCondensed-Black',
  BlackItalic:       'CanelaCondensed-BlackItalic',
} as const;

export const CANELA_FONTS = {
  [Canela.Thin]:              require('../../assets/fonts/Canela-Thin-Trial.otf'),
  [Canela.ThinItalic]:        require('../../assets/fonts/Canela-ThinItalic-Trial.otf'),
  [Canela.Light]:             require('../../assets/fonts/Canela-Light-Trial.otf'),
  [Canela.LightItalic]:       require('../../assets/fonts/Canela-LightItalic-Trial.otf'),
  [Canela.Regular]:           require('../../assets/fonts/Canela-Regular-Trial.otf'),
  [Canela.RegularItalic]:     require('../../assets/fonts/Canela-RegularItalic-Trial.otf'),
  [Canela.Medium]:            require('../../assets/fonts/Canela-Medium-Trial.otf'),
  [Canela.MediumItalic]:      require('../../assets/fonts/Canela-MediumItalic-Trial.otf'),
  [Canela.Bold]:              require('../../assets/fonts/Canela-Bold-Trial.otf'),
  [Canela.BoldItalic]:        require('../../assets/fonts/Canela-BoldItalic-Trial.otf'),
  [Canela.Black]:             require('../../assets/fonts/Canela-Black-Trial.otf'),
  [Canela.BlackItalic]:       require('../../assets/fonts/Canela-BlackItalic-Trial.otf'),

  [CanelaText.Thin]:          require('../../assets/fonts/CanelaText-Thin-Trial.otf'),
  [CanelaText.ThinItalic]:    require('../../assets/fonts/CanelaText-ThinItalic-Trial.otf'),
  [CanelaText.Light]:         require('../../assets/fonts/CanelaText-Light-Trial.otf'),
  [CanelaText.LightItalic]:   require('../../assets/fonts/CanelaText-LightItalic-Trial.otf'),
  [CanelaText.Regular]:       require('../../assets/fonts/CanelaText-Regular-Trial.otf'),
  [CanelaText.RegularItalic]: require('../../assets/fonts/CanelaText-RegularItalic-Trial.otf'),
  [CanelaText.Medium]:        require('../../assets/fonts/CanelaText-Medium-Trial.otf'),
  [CanelaText.MediumItalic]:  require('../../assets/fonts/CanelaText-MediumItalic-Trial.otf'),
  [CanelaText.Bold]:          require('../../assets/fonts/CanelaText-Bold-Trial.otf'),
  [CanelaText.BoldItalic]:    require('../../assets/fonts/CanelaText-BoldItalic-Trial.otf'),
  [CanelaText.Black]:         require('../../assets/fonts/CanelaText-Black-Trial.otf'),
  [CanelaText.BlackItalic]:   require('../../assets/fonts/CanelaText-BlackItalic-Trial.otf'),

  [CanelaCondensed.Thin]:          require('../../assets/fonts/CanelaCondensed-Thin-Trial.otf'),
  [CanelaCondensed.ThinItalic]:    require('../../assets/fonts/CanelaCondensed-ThinItalic-Trial.otf'),
  [CanelaCondensed.Light]:         require('../../assets/fonts/CanelaCondensed-Light-Trial.otf'),
  [CanelaCondensed.LightItalic]:   require('../../assets/fonts/CanelaCondensed-LightItalic-Trial.otf'),
  [CanelaCondensed.Regular]:       require('../../assets/fonts/CanelaCondensed-Regular-Trial.otf'),
  [CanelaCondensed.RegularItalic]: require('../../assets/fonts/CanelaCondensed-RegularItalic-Trial.otf'),
  [CanelaCondensed.Medium]:        require('../../assets/fonts/CanelaCondensed-Medium-Trial.otf'),
  [CanelaCondensed.MediumItalic]:  require('../../assets/fonts/CanelaCondensed-MediumItalic-Trial.otf'),
  [CanelaCondensed.Bold]:          require('../../assets/fonts/CanelaCondensed-Bold-Trial.otf'),
  [CanelaCondensed.BoldItalic]:    require('../../assets/fonts/CanelaCondensed-BoldItalic-Trial.otf'),
  [CanelaCondensed.Black]:         require('../../assets/fonts/CanelaCondensed-Black-Trial.otf'),
  [CanelaCondensed.BlackItalic]:   require('../../assets/fonts/CanelaCondensed-BlackItalic-Trial.otf'),
};
