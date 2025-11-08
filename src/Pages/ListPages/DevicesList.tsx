// src/components/DevicesList.tsx
import React from "react";
import { createColumnHelper } from "@tanstack/react-table";
import { Link } from "react-router-dom";
import { MdAdd } from "react-icons/md";
import ListWrapper from "../../Components/ListWrapper.tsx/ListWrapper";
import ActionRow from "../../Components/ActionRow/ActionRow";
import { Category } from "./CategoriesList";

export type Device = {
  id: string;
  lookup_key: string;
  lookup_value: string;
  lookup_table: string;
  lookup_field: string;
  category?: string;
  parent_category?:Category
};

const getColumns = () => {
  const columnHelper = createColumnHelper<Device>();
  return [
    columnHelper.accessor("lookup_value", {
      header: () => <span>Lookup Value</span>,
      cell: (info) => info.getValue(),
    }),
    columnHelper.accessor("parent_category", {
      header: () => <span>Category</span>,
      cell: (info) => info?.getValue()?.lookup_value || "N/A",
    }),
    columnHelper.display({
      id: "actions",
      header: "Actions",
      cell: (props) => (
        <ActionRow>
          <ActionRow.ViewButton
            item={props.row.original}
            to={`/devices/view/${props.row.original.id}`}
          />
        </ActionRow>
      ),
    }),
  ];
};

function DevicesList() {
  return (
    <div>
      <h2>Devices List</h2>
      <Link className="add-entry" to='/admin/manage-devices/add'><MdAdd /> Add device</Link>
      <ListWrapper
        columns={getColumns()}
        queryKey="devices"
        endPoint="lookups-search/?lookup_table=property_devices&lookup_field=devices" // Adjust this endpoint to fetch devices
      />
    </div>
  );
}

export default DevicesList;
