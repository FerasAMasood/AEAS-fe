import React from "react";
import Equation from "../../Components/Equation";

export default function EquationDemo() {
  // Example formulas (common in energy reporting):
  // - EUI (Energy Use Intensity): annual energy / gross floor area
  // - ECI (Energy Cost Intensity): annual cost / gross floor area
  const euiLatex = String.raw`EUI = \frac{E_{\text{annual}}}{A_{\text{gross}}}`;
  const eciLatex = String.raw`ECI = \frac{C_{\text{annual}}}{A_{\text{gross}}}`;

  return (
    <div dir="rtl" style={{ padding: 24 }}>
      <h2 style={{ marginBottom: 16 }}>عرض المعادلات (KaTeX)</h2>

      <p style={{ marginBottom: 12 }}>
        مثال <strong>Inline</strong>:{" "}
        <Equation inline latex={String.raw`EUI`} />{" "}
        هو مؤشر كثافة استخدام الطاقة.
      </p>

      <div style={{ marginTop: 20 }}>
        <h4 style={{ marginBottom: 8 }}>EUI</h4>
        <Equation latex={euiLatex} />
      </div>

      <div style={{ marginTop: 20 }}>
        <h4 style={{ marginBottom: 8 }}>ECI</h4>
        <Equation latex={eciLatex} />
      </div>
    </div>
  );
}


