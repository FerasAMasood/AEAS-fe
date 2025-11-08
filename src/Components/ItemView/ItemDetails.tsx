import React from "react";

function ItemDetails({ children }: { children: React.ReactNode }) {
  return <div className="item-details">{children}</div>;
}

export default ItemDetails;
