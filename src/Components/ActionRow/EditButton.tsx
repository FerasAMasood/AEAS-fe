import React from "react";
import { FaRegEdit } from "react-icons/fa";
import { Link } from "react-router-dom";

function EditButton() {
  return (
    <Link className="action-row-button" title="Edit" to="">
      <FaRegEdit />
    </Link>
  );
}

export default EditButton;
