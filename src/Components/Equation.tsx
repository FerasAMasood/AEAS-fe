import React from "react";
import { BlockMath, InlineMath } from "react-katex";

type EquationProps = {
  latex: string;
  inline?: boolean;
  className?: string;
};

type EquationErrorBoundaryProps = {
  latex: string;
  className?: string;
  children: React.ReactNode;
};

type EquationErrorBoundaryState = {
  hasError: boolean;
};

class EquationErrorBoundary extends React.PureComponent<
  EquationErrorBoundaryProps,
  EquationErrorBoundaryState
> {
  state: EquationErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): EquationErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    // eslint-disable-next-line no-console
    console.warn("[Equation] Failed to render KaTeX. Falling back to raw LaTeX.", {
      error,
      latex: this.props.latex,
    });
  }

  render() {
    const { hasError } = this.state;
    const { latex, className, children } = this.props;

    if (hasError) {
      return (
        <code dir="ltr" className={className} style={{ unicodeBidi: "isolate" }}>
          {latex}
        </code>
      );
    }

    return <>{children}</>;
  }
}

export default function Equation({ latex, inline = false, className }: EquationProps) {
  const commonStyle: React.CSSProperties = {
    direction: "ltr",
    unicodeBidi: "isolate",
  };

  if (inline) {
    return (
      <span dir="ltr" className={className} style={{ ...commonStyle, display: "inline-block" }}>
        <EquationErrorBoundary latex={latex} className={className}>
          <InlineMath math={latex} />
        </EquationErrorBoundary>
      </span>
    );
  }

  return (
    <div
      dir="ltr"
      className={className}
      style={{ ...commonStyle, margin: "0.75rem 0", overflowX: "auto" }}
    >
      <EquationErrorBoundary latex={latex} className={className}>
        <BlockMath math={latex} />
      </EquationErrorBoundary>
    </div>
  );
}
