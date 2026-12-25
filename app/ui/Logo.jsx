// ../pub-game-store/native/ui/Logo.jsx
// reconstructed from the esbuild bundle in eboot.bin

import '../assets/Inter-Regular.ttf';
import { jsx, jsxs } from 'react/jsx-runtime';
import { Path, Svg, Text, View } from '@ps5-react/core';
import { colors } from './colors.js';
import { px } from './scale.js';

  // Nightcrate's mark: a crate under a crescent moon, beside the word (and on its own where the word won't fit).
  function LogoMark({ size = 28, color = colors.fg }) {
    return /* @__PURE__ */ (0, jsxs)(Svg, { width: px(size), height: px(size), viewBox: "0 0 32 32", children: [
      /* @__PURE__ */ (0, jsx)(Path, { d: "M8 12h16a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V15a3 3 0 0 1 3-3Z", fill: "none", stroke: color, strokeWidth: 3 }),
      /* @__PURE__ */ (0, jsx)(Path, { d: "M9.5 24.5 22.5 15.5", fill: "none", stroke: color, strokeWidth: 3 }),
      /* @__PURE__ */ (0, jsx)(Path, { d: "M24 0.8A4.4 4.4 0 0 0 24 9.6A5.8 5.8 0 0 1 24 0.8Z", fill: color })
    ] });
  }
  function Logo({ color = colors.fg }) {
    return /* @__PURE__ */ (0, jsxs)(View, { style: { flexDirection: "row", alignItems: "center", gap: 12 }, children: [
      /* @__PURE__ */ (0, jsx)(LogoMark, { color }),
      /* @__PURE__ */ (0, jsx)(Text, { style: [{ fontFamily: "Inter-Regular", fontSize: 29, fontWeight: 600, letterSpacing: -0.85 }, { color }], children: "nightcrate" })
    ] });
  }

export { Logo, LogoMark };
