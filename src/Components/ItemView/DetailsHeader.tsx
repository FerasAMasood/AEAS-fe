import React from "react";

function DetailsHeader({ children }: { children: React.ReactNode }) {
  return <span className="details-header">{children}</span>;
}

export default DetailsHeader;
