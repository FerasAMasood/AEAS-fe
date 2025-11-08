import React from "react";
import { FaTrashAlt } from "react-icons/fa";
import { Link } from "react-router-dom";

function DeleteButton() {
  return (
    <Link className="action-row-button" title="Delete" to="">
      <FaTrashAlt />
    </Link>
  );
}

export default DeleteButton;
