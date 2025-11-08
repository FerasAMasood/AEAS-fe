// src/components/PropertyTypeList.tsx
import React from "react";
import { createColumnHelper } from "@tanstack/react-table";
import { Link } from "react-router-dom";
import { MdAdd } from "react-icons/md";
import ListWrapper from "../../Components/ListWrapper.tsx/ListWrapper";
import ActionRow from "../../Components/ActionRow/ActionRow";

export type PropertyType = {
  id: string;
  lookup_key: string;
  lookup_value: string;
  lookup_table: string;
  lookup_field: string;
  category?: string;
};

const getColumns = () => {
  const columnHelper = createColumnHelper<PropertyType>();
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
            to={`/property_type/view/${props.row.original.id}`}
          />
        </ActionRow>
      ),
    }),
  ];
};

function PropertyTypeList() {
  return (
    <div>
      <h2>Property Type List</h2>
      <ListWrapper
        columns={getColumns()}
        queryKey="property_type"
        endPoint="lookups-search/?lookup_table=property&lookup_field=property_type" // Adjust this endpoint to fetch property types
      />
    </div>
  );
}

export default PropertyTypeList;
