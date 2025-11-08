import React from "react";
import EditButton from "./EditButton";
import ViewButton from "./ViewButton";
import DeleteButton from "./DeleteButton";
import './action-row.css'
function ActionRow({children}:{children:React.ReactNode}) {
  return (
    <div className="action-row">
        {children}
    </div>
  );
}
ActionRow.EditButton = EditButton;
ActionRow.ViewButton = ViewButton;
ActionRow.DeleteButton = DeleteButton;

export default ActionRow;
