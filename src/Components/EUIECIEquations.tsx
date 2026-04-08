import React from "react";
import Equation from "./Equation";

/**
 * Demo component that renders EUI and ECI equations as shown in the requirements.
 * These equations are commonly used in energy reporting.
 */
type EUIECIEquationsProps = {
  ref?: React.Ref<HTMLDivElement>;
  totalConditionedSpaceM2?: number | string;
};

const EUIECIEquations = React.forwardRef<HTMLDivElement, EUIECIEquationsProps>((props, ref) => {
  const rawSpace = props.totalConditionedSpaceM2 ?? 2216.4;
  const spaceValue = typeof rawSpace === 'number'
    ? rawSpace
    : parseFloat(String(rawSpace).replace(/[^0-9.]/g, ''));
  const conditionedSpace = Number.isFinite(spaceValue) && spaceValue > 0 ? spaceValue : 2216.4;

  // EUI (Energy Use Intensity) equation
  // Definition: EUI = (Total Energy Consumed in MJ) / (Total Conditioned Space in m²)
  const euiDefinition = String.raw`EUI = \frac{\text{Total Energy Consumed in MJ}}{\text{Total Conditioned Space in m}^{2}}`;
  // Calculation with numerical values (using \text for comma formatting)
  const euiNumerator = 688212;
  const euiResult = euiNumerator / conditionedSpace;
  const euiCalculation = String.raw`\frac{${euiNumerator.toLocaleString('en-US').replace(/,/g, '\\text{,}')}}{${conditionedSpace}} = ${euiResult.toFixed(1)} \text{ MJ/m}^{2}`;

  // ECI (Energy Cost Intensity) equation
  // Definition: ECI = (Total Energy Consumed in NIS) / (Total Conditioned Space in m²)
  const eciDefinition = String.raw`ECI = \frac{\text{Total Energy Consumed in NIS}}{\text{Total Conditioned Space in m}^{2}}`;
  // Calculation with numerical values
  const eciNumerator = 133945.6;
  const eciResult = eciNumerator / conditionedSpace;
  const eciCalculation = String.raw`\frac{${eciNumerator}}{${conditionedSpace}} = ${eciResult.toFixed(2)} \text{ NIS/m}^{2}`;

  return (
    <div ref={ref} data-ref="cooling-equations" style={{ marginTop: '24px', marginBottom: '16px' }}>
      {/* EUI Equation */}
      <div style={{ marginBottom: '32px' }}>
        <Equation latex={euiDefinition} />
        <Equation latex={euiCalculation} />
      </div>

      {/* ECI Equation */}
      <div>
        <Equation latex={eciDefinition} />
        <Equation latex={eciCalculation} />
      </div>
    </div>
  );
});

EUIECIEquations.displayName = 'EUIECIEquations';

export default EUIECIEquations;

