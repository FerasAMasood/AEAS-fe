import React, { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import "./view-page.css";
import { getAuthHeaders } from "../../utils/auth";
import { useNotification } from "../../contexts/NotificationContext";
import { getApiUrl } from "../../utils/apiConfig";

interface PropertyUsage {
  id: number;
  lookup_key: string;
  lookup_value: string;
  lookup_table: string;
  lookup_field: string;
  created_at: string;
  updated_at: string;
}

const PropertyUsageView: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { showNotification } = useNotification();
  const [propertyUsage, setPropertyUsage] = useState<PropertyUsage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!id) return;

    setLoading(true);
    setError(null);

    fetch(`${getApiUrl()}/lookups/${id}`, {
      method: "GET",
      headers: getAuthHeaders(),
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error("Failed to load property usage");
        }
        return response.json();
      })
      .then((data) => {
        setPropertyUsage(data);
      })
      .catch((err) => {
        setError(err?.message ?? "Failed to load property usage");
      })
      .finally(() => {
        setLoading(false);
      });
  }, [id]);

  const handleDelete = async () => {
    if (!window.confirm("Are you sure you want to delete this property usage?")) return;

    setDeleting(true);
    try {
      const response = await fetch(`${getApiUrl()}/lookups/${id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || "Failed to delete property usage");
      }

      showNotification("Property usage deleted successfully!", 'success');
      navigate("/admin/manage-property-usage");
    } catch (err: any) {
      showNotification(err?.message ?? "Failed to delete property usage", 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleEdit = () => {
    navigate(`/admin/settings/property_usage/${id}`);
  };

  if (loading) {
    return (
      <div className="page view-page">
        <p>Loading...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="page view-page">
        <p className="text-red-600">{error}</p>
        <Link to="/admin/manage-property-usage" style={{ marginTop: "20px", display: "inline-block" }}>
          Back to Property Usage List
        </Link>
      </div>
    );
  }

  if (!propertyUsage) {
    return (
      <div className="page view-page">
        <p>Property usage not found.</p>
        <Link to="/admin/manage-property-usage" style={{ marginTop: "20px", display: "inline-block" }}>
          Back to Property Usage List
        </Link>
      </div>
    );
  }

  return (
    <div className="page view-page">
      <div style={{ marginBottom: "20px" }}>
        <Link
          to="/admin/manage-property-usage"
          style={{
            padding: "8px 15px",
            backgroundColor: "#6c757d",
            color: "white",
            textDecoration: "none",
            borderRadius: "4px",
            display: "inline-block",
            marginBottom: "20px",
          }}
        >
          ← Back to Property Usage List
        </Link>
      </div>

      <h2 style={{ marginBottom: "30px" }}>Property Usage Details</h2>

      <div
        style={{
          backgroundColor: "#f9f9f9",
          padding: "20px",
          borderRadius: "8px",
          border: "1px solid #ddd",
          marginBottom: "20px",
        }}
      >
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <tbody>
            <tr>
              <td
                style={{
                  padding: "12px",
                  fontWeight: "bold",
                  width: "200px",
                  borderBottom: "1px solid #ddd",
                }}
              >
                Property Usage:
              </td>
              <td
                style={{
                  padding: "12px",
                  borderBottom: "1px solid #ddd",
                }}
              >
                {propertyUsage.lookup_value}
              </td>
            </tr>
            <tr>
              <td
                style={{
                  padding: "12px",
                  fontWeight: "bold",
                }}
              >
                Created At:
              </td>
              <td style={{ padding: "12px" }}>
                {new Date(propertyUsage.created_at).toLocaleString()}
              </td>
            </tr>
            <tr>
              <td
                style={{
                  padding: "12px",
                  fontWeight: "bold",
                }}
              >
                Updated At:
              </td>
              <td style={{ padding: "12px" }}>
                {new Date(propertyUsage.updated_at).toLocaleString()}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div style={{ display: "flex", gap: "10px", marginTop: "20px" }}>
        <button
          onClick={handleEdit}
          style={{
            padding: "10px 20px",
            backgroundColor: "#17a2b8",
            color: "white",
            border: "none",
            borderRadius: "4px",
            cursor: "pointer",
            fontSize: "16px",
          }}
        >
          Edit Property Usage
        </button>
        <button
          onClick={handleDelete}
          disabled={deleting}
          style={{
            padding: "10px 20px",
            backgroundColor: deleting ? "#ccc" : "#dc3545",
            color: "white",
            border: "none",
            borderRadius: "4px",
            cursor: deleting ? "not-allowed" : "pointer",
            fontSize: "16px",
          }}
        >
          {deleting ? "Deleting..." : "Delete Property Usage"}
        </button>
      </div>
    </div>
  );
};

export default PropertyUsageView;

