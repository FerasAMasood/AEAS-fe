import React from "react";
import DataTable from "../DataTable/DataTable";
import { ColumnDef } from "@tanstack/react-table";
import { useQuery } from "react-query";
type ListWrapperProps<T> = {
  endPoint: string;
  queryKey: string;
  columns: ColumnDef<T, any>[];
};
const fetchData = async (endPoint: string) => {
  const token =
    "eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJhdWQiOiIxIiwianRpIjoiOGE2Y2Y3Y2VhZjI3YWFkOTIyNjJjYjEzY2YzZGI5ZDBkN2UyODFmYTM5NTRlZjY2OWJkY2I5ZDhhOTgyNTg5Y2E1ZTdkYmMxMmUzODA2MGIiLCJpYXQiOjE2OTQ5NTg5NzQuNDQ3Nzc4LCJuYmYiOjE2OTQ5NTg5NzQuNDQ3NzgxLCJleHAiOjE3MjY1ODEzNzQuMjQ5MDk1LCJzdWIiOiIxIiwic2NvcGVzIjpbXX0.Pbw0AMwbaGC5649kvRb5vujvimC4qPWzPtUtgJdhJ1CqiX49_QBgyzlV8rdioXs9Id2twHMOJr4QcehHbmPPiN4aAlVj7xVEcBJjv4ZA2XLpr3SCeqlJpTT87CY9cSA8lRgy2OS22_kvzX0gvT65eAcqzjQXiyFVEGTLOCZ1jSj9DqtrxrqowwRIzuDmmkmeFZeafUTIXxBLjFsh7Tvo4zTPMSjYE2R12CqzPzQWqGj8gZYzkipG2vRPoI5DxUbC_0ZNgRPmca-ZOnCbhUdTdLSz1tpuqlXiCa9B174YR6FqVsZ_SkfWKV-KOr4N1Ixpk4gkok-GJ2786vaAGAHKrTx58mYrcU0Kk5PYAW_ix9mfqpLdFa_EY68Kqd_NfGvSqEBXRYlyeaMgMfZnDVyxiIu7M2Sr7n8yUrn-ZlNj5eUvnSX595LMqkgw2eoojBzCppG8XzU3AjbkNJtGkxS7aUJelpPFXK6BN71E35HvjEWwbpBsbjVF8LwME_nrt8TF5tCY9gyBosL-HRZVV379qzAhYvamn58XQn5XePJn2zPdBzNviR3SOswBRxkglQMalOCv7LOVsUyjh4tvTPhdQqUuO_c63Eu8tmBat71BCWfIdOxEu-GYeKmOdaRLhTQBjl-WHN83nzJyD9xx3xQFAqA_U3QQZLvNf29nEdlvsDs";
  const response = await fetch(`http://localhost:8000/api/${endPoint}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json", // Adjust the content type as needed
    },
  }); // Replace with your API endpoint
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
