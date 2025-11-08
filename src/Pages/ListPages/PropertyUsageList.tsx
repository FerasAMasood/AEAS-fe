// src/components/PropertyUsageList.tsx
import React from "react";
import { createColumnHelper } from "@tanstack/react-table";
import { Link } from "react-router-dom";
import { MdAdd } from "react-icons/md";
import ListWrapper from "../../Components/ListWrapper.tsx/ListWrapper";
import ActionRow from "../../Components/ActionRow/ActionRow";

export type PropertyUsage = {
  id: string;
  lookup_key: string;
  lookup_value: string;
  lookup_table: string;
  lookup_field: string;
  category?: string;
};

const getColumns = () => {
  const columnHelper = createColumnHelper<PropertyUsage>();
  return [
    columnHelper.accessor("lookup_value", {
      header: () => <span>Lookup Value</span>,
      cell: (info) => info.getValue(),
    }),
    columnHelper.display({
      id: "actions",
      header: "Actions",
      cell: (props) => (
        <ActionRow>
          <ActionRow.ViewButton
            item={props.row.original}
            to={`/property_usage/view/${props.row.original.id}`}
          />
        </ActionRow>
      ),
    }),
  ];
};

function PropertyUsageList() {
  return (
    <div>
      <h2>Property Usage List</h2>
      <Link className="add-entry" to="/admin/settings/property_usage"><MdAdd /> Add property usage</Link>
      <ListWrapper
        columns={getColumns()}
        queryKey="property_usage"
        endPoint="lookups-search/?lookup_table=property&lookup_field=property_usage" // Adjust this endpoint to fetch property usages
      />
    </div>
  );
}

export default PropertyUsageList;
