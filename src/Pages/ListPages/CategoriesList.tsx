// src/components/CategoriesList.tsx
import React from "react";
import { createColumnHelper } from "@tanstack/react-table";
import { Link } from "react-router-dom";
import { MdAdd } from "react-icons/md";
import ListWrapper from "../../Components/ListWrapper.tsx/ListWrapper";
import ActionRow from "../../Components/ActionRow/ActionRow";

// Define the type for Category
export type Category = {
  id: string;
  lookup_key: string;
  lookup_value: string;
  lookup_table: string;
  lookup_field: string;
  category?: string;
};
const getColumns = () => {
  const columnHelper = createColumnHelper<Category>();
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
            to={`/categories/view/${props.row.original.id}`}
          />
        </ActionRow>
      ),
    }),
  ];
};

function CategoriesList() {
  return (
    <div>
      <h2>Categories List</h2>
      <ListWrapper
        columns={getColumns()}
        queryKey="categories"
        endPoint="lookups-search/?lookup_table=property_devices&lookup_field=device_category" // Adjust this endpoint to fetch categories
      />
    </div>
  );
}

export default CategoriesList;
