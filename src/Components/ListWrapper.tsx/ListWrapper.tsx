import React from "react";
import DataTable from "../DataTable/DataTable";
import { ColumnDef } from "@tanstack/react-table";
import { useQuery } from "react-query";
import { getApiUrl } from "../../utils/apiConfig";
import { getAuthHeaders } from "../../utils/auth";
type ListWrapperProps<T> = {
  endPoint: string;
  queryKey: string;
  columns: ColumnDef<T, any>[];
};
const fetchData = async (endPoint: string) => {
  const response = await fetch(`${getApiUrl()}/${endPoint}`, {
    method: "GET",
    headers: getAuthHeaders(),
  });
  if (!response.ok) {
    throw new Error("Network response was not ok");
  }
  return response.json();
};

const ListWrapper = <T,>({
  columns,
  endPoint,
  queryKey,
}: ListWrapperProps<T>) => {
   const { data, isLoading, isError } = useQuery(`list-${queryKey}`, () =>
     fetchData(endPoint)
   );
  //const isLoading = false, isError = false;
  //@ts-ignore
  // const data: T[] = [{
  //   id: 1,
  //   name: "Feras Masood's house",
  //   totalPower: 1333,
  //   audited: false
  // }]
  if (isLoading) {
    return <div>Loading...</div>;
  }

  if (isError) {
    return <div>Error fetching data</div>;
  }
  return <DataTable columns={columns} data={data} />;
};

export default ListWrapper;
