// src/components/AbbreviationList.tsx
import React from "react";
import { createColumnHelper } from "@tanstack/react-table";
import { Link } from "react-router-dom";
import { MdAdd } from "react-icons/md";
import ListWrapper from "../../Components/ListWrapper.tsx/ListWrapper";
import ActionRow from "../../Components/ActionRow/ActionRow";

export type Abbreviation = {
  abbreviation: string;
  meaning: string;
};

const getColumns = () => {
  const columnHelper = createColumnHelper<Abbreviation>();
  return [
    columnHelper.accessor("abbreviation", {
      header: () => <span>Abbreviation</span>,
      cell: (info) => info.getValue(),
    }),
    columnHelper.accessor("meaning", {
      header: () => <span>Meaning</span>,
      cell: (info) => info.getValue(),
    }),
    columnHelper.display({
      id: "actions",
      header: "Actions",
      cell: (props) => (
        <ActionRow>
          <ActionRow.ViewButton
            item={props.row.original}
            to={`/abbreviations/view/${props.row.original.abbreviation}`}
          />
        </ActionRow>
      ),
    }),
  ];
};

function AbbreviationList() {
  return (
    <div>
      <h2>Abbreviation List</h2>
      <Link className="add-entry" to='add'><MdAdd /> Add abbreviation</Link>
      <ListWrapper
        columns={getColumns()}
        queryKey="abbreviations"
        endPoint="abbreviations"
      />
    </div>
  );
}

export default AbbreviationList;
