import React, { useState, useEffect, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import { MdAdd } from "react-icons/md";
import { formatEbillDateShort, formatCurrency } from "../../utils/ebillUtils";
import { useNotification } from "../../contexts/NotificationContext";
import { getApiUrl } from "../../utils/apiConfig";
import { getAuthHeaders } from "../../utils/auth";

interface Ebill {
  id: number;
  property_id: number;
  date: string;
  value: number;
  energy_consumption_kwh: number;
  created_at: string;
  updated_at: string;
  property?: {
    id: number;
    property_name: string;
  };
}

interface Property {
  id: number;
  property_name: string;
}

const EbillsList: React.FC = () => {
  const [ebills, setEbills] = useState<Ebill[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>("");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const navigate = useNavigate();
  const { showNotification } = useNotification();

  useEffect(() => {
    // Load properties
    fetch(`${getApiUrl()}/properties`, {
      method: "GET",
      headers: getAuthHeaders(),
    })
      .then((res) => res.json())
      .then((data) => setProperties(data))
      .catch((err) => console.error("Error loading properties:", err));
  }, []);

  const loadEbills = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const url = selectedPropertyId
        ? `${getApiUrl()}/ebills?property_id=${selectedPropertyId}`
        : `${getApiUrl()}/ebills`;

      const response = await fetch(url, {
        method: "GET",
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        throw new Error("Failed to load ebills");
      }

      const data = await response.json();
      // Sort by date
      const sorted = [...data].sort((a: Ebill, b: Ebill) => {
        if (sortOrder === "desc") {
          return b.date.localeCompare(a.date);
        } else {
          return a.date.localeCompare(b.date);
        }
      });
      const normalized = sorted.map((item: any) => ({
        ...item,
        value: typeof item.value === 'number' ? item.value : parseFloat(item.value ?? '0'),
        energy_consumption_kwh: typeof item.energy_consumption_kwh === 'number'
          ? item.energy_consumption_kwh
          : parseFloat(item.energy_consumption_kwh ?? '0'),
      }));
      setEbills(normalized);
    } catch (err: any) {
      setError(err?.message ?? "Failed to load ebills");
    } finally {
      setLoading(false);
    }
  }, [selectedPropertyId, sortOrder]);

  useEffect(() => {
    loadEbills();
  }, [loadEbills]);

  const handleDelete = async (id: number, date: string, propertyName: string) => {
    if (!window.confirm(`Are you sure you want to delete the ebill for ${formatEbillDateShort(date)} (${propertyName})?`)) {
      return;
    }

    try {
      const response = await fetch(`${getApiUrl()}/ebills/${id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        throw new Error("Failed to delete ebill");
      }

      showNotification("Ebill deleted successfully!", 'success');
      loadEbills();
    } catch (err: any) {
      showNotification(err?.message ?? "Failed to delete ebill", 'error');
    }
  };

  const toggleSort = () => {
    const newOrder = sortOrder === "desc" ? "asc" : "desc";
    setSortOrder(newOrder);
  };

  if (loading && ebills.length === 0) {
    return <div className="page"><p>Loading ebills...</p></div>;
  }

  return (
    <div className="page">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
        <h2>Electricity Bills</h2>
        <div style={{ display: "flex", gap: "10px" }}>
          <Link className="add-entry" to="/ebills/add">
            <MdAdd /> Add Ebill
          </Link>
          <Link className="add-entry" to="/ebills/bulk" style={{ backgroundColor: "#28a745" }}>
            <MdAdd /> Bulk Add
          </Link>
        </div>
      </div>

      {error && <div style={{ color: "red", marginBottom: "15px" }}>{error}</div>}

      {/* Filters */}
      <div style={{ marginBottom: "20px", display: "flex", gap: "15px", alignItems: "center" }}>
        <div>
          <label htmlFor="property-filter" style={{ marginRight: "10px" }}>
            Filter by Property:
          </label>
          <select
            id="property-filter"
            value={selectedPropertyId}
            onChange={(e) => setSelectedPropertyId(e.target.value)}
            style={{ padding: "5px 10px", minWidth: "200px" }}
          >
            <option value="">All Properties</option>
            {properties.map((prop) => (
              <option key={prop.id} value={prop.id}>
                {prop.property_name}
              </option>
            ))}
          </select>
        </div>
        <button onClick={toggleSort} style={{ padding: "5px 15px" }}>
          Sort by Date ({sortOrder === "desc" ? "↓ Newest" : "↑ Oldest"})
        </button>
      </div>

      {/* Table */}
      {ebills.length === 0 ? (
        <p>No ebills found. <Link to="/ebills/add">Add your first ebill</Link></p>
      ) : (
        <table border={1} style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ backgroundColor: "#f5f5f5" }}>
              <th style={{ padding: "10px", textAlign: "left" }}>Date</th>
              <th style={{ padding: "10px", textAlign: "left" }}>Property</th>
              <th style={{ padding: "10px", textAlign: "right" }}>Energy Consumption (kWh)</th>
              <th style={{ padding: "10px", textAlign: "right" }}>Cost (₪)</th>
              <th style={{ padding: "10px", textAlign: "center" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {ebills.map((ebill) => (
              <tr key={ebill.id}>
                <td style={{ padding: "10px" }}>{formatEbillDateShort(ebill.date)}</td>
                <td style={{ padding: "10px" }}>{ebill.property?.property_name || `Property #${ebill.property_id}`}</td>
                <td style={{ padding: "10px", textAlign: "right" }}>{
                  ebill.energy_consumption_kwh.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                }</td>
                <td style={{ padding: "10px", textAlign: "right" }}>{formatCurrency(ebill.value)}</td>
                <td style={{ padding: "10px", textAlign: "center" }}>
                  <button
                    onClick={() => navigate(`/ebills/edit/${ebill.id}`)}
                    style={{
                      padding: "5px 10px",
                      marginRight: "5px",
                      backgroundColor: "#007bff",
                      color: "white",
                      border: "none",
                      borderRadius: "3px",
                      cursor: "pointer",
                    }}
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(ebill.id, ebill.date, ebill.property?.property_name || "")}
                    style={{
                      padding: "5px 10px",
                      backgroundColor: "#dc3545",
                      color: "white",
                      border: "none",
                      borderRadius: "3px",
                      cursor: "pointer",
                    }}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
};

export default EbillsList;

