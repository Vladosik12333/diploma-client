import { definePreset } from '@primeuix/themes'
import Aura from '@primeuix/themes/aura'

const RoamPreset = definePreset(Aura, {
  semantic: {
    primary: {
      50: '#edf3ed',
      100: '#dce9dc',
      200: '#bed5c0',
      300: '#99bb9e',
      400: '#719876',
      500: '#52765d',
      600: '#3c604b',
      700: '#304b3c',
      800: '#263d30',
      900: '#1d3025',
      950: '#14231b',
    },
    colorScheme: {
      light: {
        primary: {
          color: '{primary.700}',
          contrastColor: '#ffffff',
          hoverColor: '{primary.800}',
          activeColor: '{primary.900}',
        },
        surface: {
          0: '#ffffff',
          50: '#f8f8f5',
          100: '#f1f1ec',
          200: '#e7e8e2',
          300: '#d6d9d1',
          400: '#aeb5aa',
          500: '#858e83',
          600: '#687267',
          700: '#4d574e',
          800: '#343d36',
          900: '#242b28',
          950: '#171c19',
        },
        formField: {
          hoverBorderColor: '{primary.color}',
        },
        focusRing: {
          color: '{primary.400}',
          shadow: '0 0 0 3px color-mix(in srgb, {primary.400}, transparent 80%)',
        },
      },
    },
  },
  components: {
    toolbar: {
      root: {
        background: 'transparent',
        borderColor: 'transparent',
        borderRadius: '0',
        padding: '0',
      },
    },
    inputtext: {
      root: {
        background: 'transparent',
        borderColor: '{surface.300}',
        hoverBorderColor: '{primary.color}',
        focusBorderColor: '{primary.color}',
        color: '{surface.700}',
        placeholderColor: '{surface.500}',
        focusRing: {
          color: '{primary.400}',
          shadow: '0 0 0 3px color-mix(in srgb, {primary.400}, transparent 80%)',
        },
      },
    },
    iconfield: {
      icon: { color: '{surface.400}' },
    },
    divider: {
      root: { borderColor: '{surface.200}' },
      horizontal: { margin: '0', padding: '0' },
    },
  },
})

export default RoamPreset
