import React, { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import "./view-page.css";
import { getAuthHeaders } from "../../utils/auth";
import { useNotification } from "../../contexts/NotificationContext";
import { getApiUrl } from "../../utils/apiConfig";

interface Device {
  id: number;
  lookup_key: string;
  lookup_value: string;
  lookup_table: string;
  lookup_field: string;
  category?: number;
  parent_category?: {
    id: number;
    lookup_value: string;
  };
  created_at: string;
  updated_at: string;
}

const DeviceView: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { showNotification } = useNotification();
  const [device, setDevice] = useState<Device | null>(null);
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
          throw new Error("Failed to load device");
        }
        return response.json();
      })
      .then((data) => {
        setDevice(data);
      })
      .catch((err) => {
        setError(err?.message ?? "Failed to load device");
      })
      .finally(() => {
        setLoading(false);
      });
  }, [id]);

  const handleDelete = async () => {
    if (!window.confirm("Are you sure you want to delete this device?")) return;

    setDeleting(true);
    try {
      const response = await fetch(`${getApiUrl()}/lookups/${id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || "Failed to delete device");
      }

      showNotification("Device deleted successfully!", 'success');
      navigate("/admin/manage-devices");
    } catch (err: any) {
      showNotification(err?.message ?? "Failed to delete device", 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleEdit = () => {
    navigate(`/admin/settings/devices/${id}`);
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
        <Link to="/admin/manage-devices" style={{ marginTop: "20px", display: "inline-block" }}>
          Back to Devices List
        </Link>
      </div>
    );
  }

  if (!device) {
    return (
      <div className="page view-page">
        <p>Device not found.</p>
        <Link to="/admin/manage-devices" style={{ marginTop: "20px", display: "inline-block" }}>
          Back to Devices List
        </Link>
      </div>
    );
  }

  return (
    <div className="page view-page">
      <div style={{ marginBottom: "20px" }}>
        <Link
          to="/admin/manage-devices"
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
          ← Back to Devices List
        </Link>
      </div>

      <h2 style={{ marginBottom: "30px" }}>Device Details</h2>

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
                Device Name:
              </td>
              <td
                style={{
                  padding: "12px",
                  borderBottom: "1px solid #ddd",
                }}
              >
                {device.lookup_value}
              </td>
            </tr>
            <tr>
              <td
                style={{
                  padding: "12px",
                  fontWeight: "bold",
                  borderBottom: "1px solid #ddd",
                }}
              >
                Category:
              </td>
              <td
                style={{
                  padding: "12px",
                  borderBottom: "1px solid #ddd",
                }}
              >
                {device.parent_category?.lookup_value || "N/A"}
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
                {new Date(device.created_at).toLocaleString()}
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
                {new Date(device.updated_at).toLocaleString()}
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
          Edit Device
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
          {deleting ? "Deleting..." : "Delete Device"}
        </button>
      </div>
    </div>
  );
};

export default DeviceView;

