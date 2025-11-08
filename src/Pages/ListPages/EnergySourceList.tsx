// src/components/EnergySourceList.tsx
import React from "react";
import { createColumnHelper } from "@tanstack/react-table";
import { Link } from "react-router-dom";
import { MdAdd } from "react-icons/md";
import ListWrapper from "../../Components/ListWrapper.tsx/ListWrapper";
import ActionRow from "../../Components/ActionRow/ActionRow";

export type EnergySource = {
  id: number;
  name: string;
  unit: string;
  type: string; // thermal or electricity
};

const getColumns = () => {
  const columnHelper = createColumnHelper<EnergySource>();
  return [
    columnHelper.accessor("name", {
      header: () => <span>Name</span>,
      cell: (info) => info.getValue(),
    }),
    columnHelper.accessor("unit", {
      header: () => <span>Unit</span>,
      cell: (info) => info.getValue(),
    }),
    columnHelper.accessor("type", {
      header: () => <span>Type</span>,
      cell: (info) => info.getValue(),
    }),
    columnHelper.display({
      id: "actions",
      header: "Actions",
      cell: (props) => (
        <ActionRow>
          <ActionRow.ViewButton
            item={props.row.original}
            to={`/admin/energy-sources/view/${props.row.original.id}`}
          />
        </ActionRow>
      ),
    }),
  ];
};

function EnergySourceList() {
  return (
    <div>
      <h2>Energy Source List</h2>
      <Link className="add-entry" to="add">
        <MdAdd /> Add Energy Source
      </Link>
      <ListWrapper
        columns={getColumns()}
        queryKey="energy-sources"
        endPoint="energy-sources"
      />
    </div>
  );
}

export default EnergySourceList;
