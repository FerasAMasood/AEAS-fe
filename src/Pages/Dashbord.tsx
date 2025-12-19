import React from "react";
import { useQuery } from "react-query";
import { getAuthHeaders } from "../utils/auth";
import PageTitle from "../Components/PageTitle";
import { getApiUrl } from "../utils/apiConfig";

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

function Dashbord() {
  const {
    data: properties,
    isLoading: propertiesLoading,
    isError: propertiesError,
  } = useQuery(`list-properties`, () => fetchData("properties"));
  const {
    data: reports,
    isLoading: reportsLoading,
    isError: reportsError,
  } = useQuery(`list-reports`, () => fetchData("reports"));

  const {
    data: devices,
  } = useQuery(`devices`, () => fetchData("lookups-search/?lookup_table=property_devices&lookup_field=devices"));
  const {
    data: categories,
  } = useQuery(`categories`, () => fetchData("lookups-search/?lookup_table=property_devices&lookup_field=device_category"));
  return (
    <div>
      <PageTitle title="Dashboard" />
      <h1>System Dashboard</h1>
      <div style={{ marginTop: "20px", display: "flex", gap: "10px", borderRadius: "15px", border:"1px solid #ccc", padding: "20px" }}>
        <button
          style={{
            backgroundColor: "#D8EFD3", // Light gray for button appearance
            border: "1px solid #000", // Border for a cleaner look
            padding: "25px 25px",
            cursor: "pointer",
            flexGrow: "1"
          }}
        >
          Add new device category (system)
        </button>
        <button
          style={{
            backgroundColor: "#D8EFD3", // Light gray for button appearance
            border: "1px solid #000", // Border for a cleaner look
            padding: "25px 25px",
            cursor: "pointer",
            flexGrow: "1"
          }}
        >
          Manage devices
        </button>
        <button
          style={{
            backgroundColor: "#D8EFD3", // Light gray for button appearance
            border: "1px solid #000", // Border for a cleaner look
            padding: "25px 25px",
            cursor: "pointer",
            flexGrow: "1"
          }}
        >
          Add new Property
        </button>
        <button
          style={{
            backgroundColor: "#D8EFD3", // Light gray for button appearance
            border: "1px solid #000", // Border for a cleaner look
            padding: "25px 25px",
            cursor: "pointer",
            flexGrow: "1"
          }}
        >
          Add Templates
        </button>
        <button
          style={{
            backgroundColor: "#D8EFD3", // Light gray for button appearance
            border: "1px solid #000", // Border for a cleaner look
            padding: "25px 25px",
            cursor: "pointer",
            flexGrow: "1"
          }}
        >
          Manage Abbriviations
        </button>
      </div>
      <div style={{ marginTop: "20px", display: "flex", gap: "10px", borderRadius: "15px", border:"1px solid #ccc", padding: "20px" }}>
      <div
           style={{
            backgroundColor: "#123524", 
            border: "1 solid #fff", 
            padding: "25px 25px",
            cursor: "pointer",
            borderRadius: "15px",
            color: "#EFE3C2",
            flexGrow: "1"
          }}
      >
        <span style={{fontSize:"64px"}}>{properties?.length ?? 0}</span> Properites
      </div>
      <div
           style={{
            backgroundColor: "#3E7B27", 
            border: "1 solid #fff", 
            padding: "25px 25px",
            cursor: "pointer",
            borderRadius: "15px",
            color: "#EFE3C2",
            flexGrow: "1"
          }}
      >
        <span style={{fontSize:"64px"}}>{reports?.length ?? 0}</span> Reports
      </div>
      <div
           style={{
            backgroundColor: "#85A947", 
            border: "1 solid #fff", 
            padding: "25px 25px",
            cursor: "pointer",
            borderRadius: "15px",
            color: "#EFE3C2",
            flexGrow: "1"
          }}
      >
        <span style={{fontSize:"64px"}}>{categories?.length ?? 0}</span> Systems (categories)
      </div>
      <div
           style={{
            backgroundColor: "#638C6D", 
            border: "1 solid #fff", 
            padding: "25px 25px",
            cursor: "pointer",
            borderRadius: "15px",
            color: "#EFE3C2",
            flexGrow: "1"
          }}
      >
        <span style={{fontSize:"64px"}}>{devices?.length ?? 0}</span> Devices avaliable
      </div>
  
      </div>
      <div style={{ marginTop: "20px", display: "flex", gap: "30px", borderRadius: "15px", border:"1px solid #ccc", padding: "20px" }}>
      {!propertiesError && !propertiesLoading && (
        <div style={{flexGrow: 1}}>
          <h3 style={{borderBottom: "1px solid #333", paddingLeft: "10px"}}>Latest properties</h3>
          {properties.slice(-3).map((_property: any, index: number) => {
            return <div style={{borderBottom: "1px solid #ccc", padding: "5px 10px"}}  key={index}>{_property.property_name}</div>;
          })}
        </div>
      )}
      {!reportsError && !reportsLoading && (
        <div style={{flexGrow: 1}}>
          <h3 style={{borderBottom: "1px solid #333", paddingLeft: "10px"}}>Latest reports</h3>
          {reports.slice(-3).map((_report: any, index: number) => {
            return <div style={{borderBottom: "1px solid #ccc", padding: "5px 10px"}}  key={index}>{_report.report_title}  for {_report.property.property_name} on {new Date(_report.date).toLocaleDateString()}</div>;
          })}
        </div>
      )}
            {categories?.length > 0 && (
        <div style={{flexGrow: 1}}>
          <h3 style={{borderBottom: "1px solid #333", paddingLeft: "10px"}}>Latest systems</h3>
          {categories.slice(-3).map((category: any, index: number) => {
            return <div style={{borderBottom: "1px solid #ccc", padding: "5px 10px"}} key={index}>{category.lookup_value}</div>;
          })}
        </div>
      )}
      {devices?.length > 0 && (
        <div style={{flexGrow: 1}}>
          <h3 style={{borderBottom: "1px solid #333", paddingLeft: "10px"}}>Latest devices</h3>
          {devices.slice(-3).map((device: any, index: number) => {
            return <div style={{borderBottom: "1px solid #ccc", padding: "5px 10px"}}  key={index}>{device.lookup_value}</div>;
          })}
        </div>
      )}
      </div>
    </div>
  );
}

export default Dashbord;
