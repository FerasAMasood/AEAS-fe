import React from "react";
import { FaEye } from "react-icons/fa";
import { Link } from "react-router-dom";
type ViewButtonProps<T> = {
    to: string;
    item: T;
}
const ViewButton= <T,>({to, item}: ViewButtonProps<T>) =>{
  return (
    <Link title="View" className="action-row-button" state={item} to={to}>
      <FaEye />
    </Link>
  );
}

export default ViewButton;
