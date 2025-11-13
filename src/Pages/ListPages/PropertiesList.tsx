import React from "react";
import { createColumnHelper } from "@tanstack/react-table";
import { Link } from "react-router-dom";
import { MdAdd } from "react-icons/md";
import ListWrapper from "../../Components/ListWrapper.tsx/ListWrapper";
import ActionRow from "../../Components/ActionRow/ActionRow";
import PageTitle from "../../Components/PageTitle";

export type Property = {
  id: string;
  property_name: string;
  totalPower: string;
  audited: boolean;
  reports: any
};
const getColumns = () => {
  const columnHelper = createColumnHelper<Property>();
  const handleGeneratePdf = (reportId: number) => {
    window.open(`http://localhost:8000/api/report-pdf/${reportId}`, '_blank'); // Change URL as needed for your Laravel setup
};
  return [
    columnHelper.accessor("id", {
      header: () => <span>ID</span>,
      cell: (info) => info.getValue(),
    }),
    columnHelper.accessor("property_name", {
      header: () => <span>Name</span>,
      cell: (info) => info.getValue(),
    }),

    columnHelper.accessor("reports", {
      header: () => <span>Audit Report</span>,
      cell: (info) => {const reports = info.getValue(); const lastReport = (reports.length) ? reports[reports.length - 1] : null; console.log(lastReport); return lastReport ? (<><a href={'/reports/report-builder/'+lastReport.id}>{lastReport.report_title} by {lastReport.auditor_name}</a><button style={{display: "none"}} onClick={() => {return; handleGeneratePdf(lastReport.id)}} className="btn btn-primary">Create PDF</button></>) : <a href={'/add-report/'+info.row.original.id}>Start Auditing</a>;},
    }),
    columnHelper.display({
      id: "actions",
      header: "Actions",
      cell: (props)=><ActionRow><ActionRow.ViewButton item={props.row.original} to={`/properties/view/${props.row.original.id}`}/></ActionRow>,
    }),
  ];
};

function PropertiesList() {
  return (
    <div>
      <PageTitle title="Properties" />
      <h2>Properties List</h2>
      <Link className="add-entry" to='add'><MdAdd /> Add property</Link>
      <ListWrapper
        columns={getColumns()}
        queryKey="properties"
        endPoint="properties"
      />
    </div>
  );
}

export default PropertiesList;
