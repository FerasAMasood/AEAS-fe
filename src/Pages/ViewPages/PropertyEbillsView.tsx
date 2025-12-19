import React, { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { formatEbillDateShort, formatCurrency } from "../../utils/ebillUtils";
import { getAuthHeaders } from "../../utils/auth";
import { useNotification } from "../../contexts/NotificationContext";
import { api } from "../../api";
import "./view-page.css";

interface Ebill {
  id: number;
  property_id: number;
  date: string;
  value: number;
  energy_consumption_kwh: number;
  created_at: string;
  updated_at: string;
}

interface Property {
  id: number;
  property_name: string;
}

const PropertyEbillsView: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { showNotification } = useNotification();
  const [property, setProperty] = useState<Property | null>(null);
  const [ebills, setEbills] = useState<Ebill[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingEbill, setEditingEbill] = useState<Ebill | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState<{ [key: string]: string[] }>({});
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [newAnalysis, setNewAnalysis] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [storing, setStoring] = useState(false);
  const [editingAnalysis, setEditingAnalysis] = useState<string>("");
  const [isAnalysisFocused, setIsAnalysisFocused] = useState(false);
  const [savingAnalysis, setSavingAnalysis] = useState(false);

  const [formData, setFormData] = useState({
    date: "",
    value: "",
    energy_consumption_kwh: "",
  });

  const loadEbills = useCallback(async () => {
    if (!id) return;

    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`http://localhost:8000/api/ebills?property_id=${id}`, {
        method: "GET",
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        throw new Error("Failed to load ebills");
      }

      const data = await response.json();
      // Sort by date (newest first)
      const sorted = [...data].sort((a: Ebill, b: Ebill) => b.date.localeCompare(a.date));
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
  }, [id]);

  const loadAnalysis = useCallback(async () => {
    if (!id) return;

    try {
      const response = await api.get(`/bills-analysis/${id}`);
      const analysisText = response.data.analysis || "";
      setAnalysis(analysisText);
      setEditingAnalysis(analysisText);
    } catch (err: any) {
      console.error("Error loading analysis:", err);
      setAnalysis(null);
      setEditingAnalysis("");
    }
  }, [id]);

  useEffect(() => {
    if (!id) return;

    // Load property
    fetch(`http://localhost:8000/api/properties/${id}`, {
      method: "GET",
      headers: getAuthHeaders(),
    })
      .then((res) => res.json())
      .then((data) => {
        setProperty(data);
        loadEbills();
        loadAnalysis();
      })
      .catch((err) => {
        console.error("Error loading property:", err);
        setError("Failed to load property");
        setLoading(false);
      });
  }, [id, loadEbills, loadAnalysis]);

  const handleAnalysisChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setEditingAnalysis(e.target.value);
  };

  const handleAnalysisBlur = () => {
    setIsAnalysisFocused(false);
  };

  const handleSaveAnalysis = async () => {
    if (!id || !analysis || analysis.trim() === "") return;
    
    setSavingAnalysis(true);
    try {
      await api.post(`/bills-analysis/store`, {
        property_id: parseInt(id),
        analysis: editingAnalysis,
      });
      setAnalysis(editingAnalysis);
      showNotification("Analysis updated successfully!", 'success');
    } catch (err: any) {
      showNotification(err?.message ?? "Failed to save analysis", 'error');
      // Revert to original on error
      setEditingAnalysis(analysis);
    } finally {
      setSavingAnalysis(false);
    }
  };

  const handleDiscardAnalysis = () => {
    if (analysis) {
      setEditingAnalysis(analysis);
    }
  };

  const handleRefreshAnalysis = async () => {
    if (!id) return;

    setAnalyzing(true);
    setNewAnalysis(null);
    try {
      const response = await api.post(`/bills-analysis/analyze`, {
        property_id: parseInt(id),
      });

      setNewAnalysis(response.data.analysis);
    } catch (err: any) {
      const errorMessage = err.response?.data?.error || err.message || "Failed to generate analysis";
      showNotification(errorMessage, 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleConfirmAnalysis = async () => {
    if (!id || !newAnalysis) return;

    setStoring(true);
    try {
      await api.post(`/bills-analysis/store`, {
        property_id: parseInt(id),
        analysis: newAnalysis,
      });

      setAnalysis(newAnalysis);
      setEditingAnalysis(newAnalysis);
      setNewAnalysis(null);
      showNotification("Analysis updated successfully!", 'success');
    } catch (err: any) {
      showNotification(err?.message ?? "Failed to store analysis", 'error');
    } finally {
      setStoring(false);
    }
  };

  const handleDiscardNewAnalysis = () => {
    setNewAnalysis(null);
  };

  const handleAddClick = () => {
    setShowAddForm(true);
    setEditingEbill(null);
    setFormData({ date: "", value: "", energy_consumption_kwh: "" });
    setFormErrors({});
  };

  const handleEditClick = (ebill: Ebill) => {
    setEditingEbill(ebill);
    setShowAddForm(true);
    setFormData({
      date: ebill.date,
      value: ebill.value.toString(),
      energy_consumption_kwh: ebill.energy_consumption_kwh.toString(),
    });
    setFormErrors({});
  };

  const handleCancel = () => {
    setShowAddForm(false);
    setEditingEbill(null);
    setFormData({ date: "", value: "", energy_consumption_kwh: "" });
    setFormErrors({});
  };

  const validateForm = (): boolean => {
    const errors: { [key: string]: string[] } = {};

    if (!formData.date) {
      errors.date = ["Date is required"];
    } else if (!/^\d{4}-\d{2}$/.test(formData.date)) {
      errors.date = ["Date must be in YYYY-MM format"];
    }

    if (!formData.value) {
      errors.value = ["Value is required"];
    } else {
      const numValue = parseFloat(formData.value);
      if (isNaN(numValue) || numValue < 0) {
        errors.value = ["Value must be a number greater than or equal to 0"];
      }
    }

    if (!formData.energy_consumption_kwh) {
      errors.energy_consumption_kwh = ["Energy consumption is required"];
    } else {
      const numEnergy = parseFloat(formData.energy_consumption_kwh);
      if (isNaN(numEnergy) || numEnergy < 0) {
        errors.energy_consumption_kwh = ["Energy consumption must be a number greater than or equal to 0"];
      }
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErrors({});

    if (!validateForm() || !id) {
      return;
    }

    setSubmitting(true);

    try {
      const url = editingEbill
        ? `http://localhost:8000/api/ebills/${editingEbill.id}`
        : "http://localhost:8000/api/ebills";
      const method = editingEbill ? "PUT" : "POST";

      const response = await fetch(url, {
        method,
        headers: getAuthHeaders(),
        body: JSON.stringify({
          property_id: parseInt(id),
          date: formData.date,
          value: parseFloat(formData.value),
          energy_consumption_kwh: parseFloat(formData.energy_consumption_kwh),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (response.status === 422) {
          setFormErrors(data.errors || {});
        } else {
          showNotification(data.message || `Failed to ${editingEbill ? "update" : "create"} ebill`, 'error');
        }
        setSubmitting(false);
        return;
      }

      showNotification(`Ebill ${editingEbill ? "updated" : "created"} successfully!`, 'success');
      handleCancel();
      loadEbills();
      loadAnalysis(); // Reload analysis after bill change
    } catch (error: any) {
      console.error(`Error ${editingEbill ? "updating" : "creating"} ebill:`, error);
      showNotification(error?.message ?? `Failed to ${editingEbill ? "update" : "create"} ebill`, 'error');
      setSubmitting(false);
      return;
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (ebillId: number, date: string) => {
    if (!window.confirm(`Are you sure you want to delete the ebill for ${formatEbillDateShort(date)}?`)) {
      return;
    }

    try {
      const response = await fetch(`http://localhost:8000/api/ebills/${ebillId}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        throw new Error("Failed to delete ebill");
      }

      showNotification("Ebill deleted successfully!", 'success');
      loadEbills();
      loadAnalysis(); // Reload analysis after bill deletion
    } catch (err: any) {
      showNotification(err?.message ?? "Failed to delete ebill", 'error');
    }
  };

  if (loading) {
    return <div className="page view-page"><p>Loading...</p></div>;
  }

  if (error) {
    return <div className="page view-page"><p className="text-red-600">{error}</p></div>;
  }

  if (!property) {
    return <div className="page view-page"><p>Property not found.</p></div>;
  }

  return (
    <div className="page view-page">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
        <div>
          <h2>Electricity Bills - {property.property_name}</h2>
          <button onClick={() => navigate(-1)} style={{ marginTop: "10px" }}>
            Back to Property
          </button>
        </div>
        {!showAddForm && (
          <button
            onClick={handleAddClick}
            style={{
              padding: "10px 20px",
              backgroundColor: "#28a745",
              color: "white",
              border: "none",
              borderRadius: "4px",
              cursor: "pointer",
              fontSize: "16px",
            }}
          >
            + Add New Ebill
          </button>
        )}
      </div>

      {/* Bills Analysis Section */}
      {!showAddForm && (
        <div style={{ marginBottom: "30px", padding: "20px", border: "1px solid #ddd", borderRadius: "5px", backgroundColor: "#f9f9f9" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "15px" }}>
            <h3 style={{ margin: 0 }}>Energy Consumption Analysis</h3>
            <button
              onClick={handleRefreshAnalysis}
              disabled={analyzing}
              style={{
                padding: "8px 16px",
                backgroundColor: analyzing ? "#ccc" : "#007bff",
                color: "white",
                border: "none",
                borderRadius: "4px",
                cursor: analyzing ? "not-allowed" : "pointer",
                fontSize: "14px",
              }}
            >
              {analyzing ? "Analyzing..." : "Refresh Analysis"}
            </button>
          </div>

          {analysis && analysis.trim() !== "" && !newAnalysis && (
            <div>
              <textarea
                value={editingAnalysis}
                onChange={handleAnalysisChange}
                onFocus={() => setIsAnalysisFocused(true)}
                onBlur={handleAnalysisBlur}
                disabled={savingAnalysis}
                style={{
                  width: "100%",
                  minHeight: "100px",
                  padding: "15px",
                  lineHeight: "1.6",
                  color: "#333",
                  fontSize: "14px",
                  fontFamily: "inherit",
                  backgroundColor: "white",
                  borderRadius: "4px",
                  border: isAnalysisFocused ? "1px solid #007bff" : "none",
                  boxShadow: isAnalysisFocused ? "0 0 0 0.2rem rgba(0, 123, 255, 0.25)" : "none",
                  outline: "none",
                  resize: "vertical",
                  cursor: isAnalysisFocused ? "text" : "pointer",
                  transition: "border 0.15s ease-in-out, box-shadow 0.15s ease-in-out",
                }}
                placeholder="Click to edit analysis..."
              />
              {editingAnalysis !== analysis && (
                <div style={{ display: "flex", gap: "10px", marginTop: "10px" }}>
                  <button
                    onClick={handleSaveAnalysis}
                    disabled={savingAnalysis}
                    style={{
                      padding: "8px 16px",
                      backgroundColor: savingAnalysis ? "#ccc" : "#28a745",
                      color: "white",
                      border: "none",
                      borderRadius: "4px",
                      cursor: savingAnalysis ? "not-allowed" : "pointer",
                      fontSize: "14px",
                    }}
                  >
                    {savingAnalysis ? "Saving..." : "Save"}
                  </button>
                  <button
                    onClick={handleDiscardAnalysis}
                    disabled={savingAnalysis}
                    style={{
                      padding: "8px 16px",
                      backgroundColor: "#6c757d",
                      color: "white",
                      border: "none",
                      borderRadius: "4px",
                      cursor: savingAnalysis ? "not-allowed" : "pointer",
                      fontSize: "14px",
                    }}
                  >
                    Discard
                  </button>
                </div>
              )}
            </div>
          )}

          {!analysis && !newAnalysis && (
            <p style={{ color: "#666", fontStyle: "italic" }}>No analysis available. Click "Refresh Analysis" to generate one.</p>
          )}

          {newAnalysis && (
            <div style={{ marginTop: "15px" }}>
              <div style={{ padding: "15px", backgroundColor: "#e7f3ff", borderRadius: "4px", border: "1px solid #b3d9ff", marginBottom: "15px" }}>
                <h4 style={{ marginTop: 0, marginBottom: "10px", color: "#0066cc" }}>New Analysis Preview:</h4>
                <p style={{ margin: 0, lineHeight: "1.6", color: "#333" }}>{newAnalysis}</p>
              </div>
              <div style={{ display: "flex", gap: "10px" }}>
                <button
                  onClick={handleConfirmAnalysis}
                  disabled={storing}
                  style={{
                    padding: "8px 16px",
                    backgroundColor: storing ? "#ccc" : "#28a745",
                    color: "white",
                    border: "none",
                    borderRadius: "4px",
                    cursor: storing ? "not-allowed" : "pointer",
                    fontSize: "14px",
                  }}
                >
                  {storing ? "Saving..." : "Confirm & Save"}
                </button>
                <button
                  onClick={handleDiscardNewAnalysis}
                  disabled={storing}
                  style={{
                    padding: "8px 16px",
                    backgroundColor: "#6c757d",
                    color: "white",
                    border: "none",
                    borderRadius: "4px",
                    cursor: storing ? "not-allowed" : "pointer",
                    fontSize: "14px",
                  }}
                >
                  Discard
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Add/Edit Form */}
      {showAddForm && (
        <div style={{ marginBottom: "30px", padding: "20px", border: "1px solid #ddd", borderRadius: "5px", backgroundColor: "#f9f9f9" }}>
          <h3>{editingEbill ? "Edit Ebill" : "Add New Ebill"}</h3>
          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom: "15px" }}>
              <label htmlFor="date" style={{ display: "block", marginBottom: "5px" }}>
                Date (YYYY-MM) *
              </label>
              <input
                type="month"
                id="date"
                value={formData.date}
                onChange={(e) => {
                  const value = e.target.value;
                  const monthValue = value.substring(0, 7);
                  setFormData({ ...formData, date: monthValue });
                }}
                style={{ width: "100%", maxWidth: "300px", padding: "8px" }}
                required
              />
              {formErrors.date && (
                <p style={{ color: "red", marginTop: "5px", fontSize: "14px" }}>{formErrors.date[0]}</p>
              )}
            </div>

            <div style={{ marginBottom: "15px" }}>
              <label htmlFor="value" style={{ display: "block", marginBottom: "5px" }}>
                Cost (₪) *
              </label>
              <input
                type="number"
                id="value"
                step="0.01"
                min="0"
                value={formData.value}
                onChange={(e) => setFormData({ ...formData, value: e.target.value })}
                placeholder="1500.50"
                style={{ width: "100%", maxWidth: "300px", padding: "8px" }}
                required
              />
              {formErrors.value && (
                <p style={{ color: "red", marginTop: "5px", fontSize: "14px" }}>{formErrors.value[0]}</p>
              )}
            </div>

            <div style={{ marginBottom: "15px" }}>
              <label htmlFor="energy_consumption_kwh" style={{ display: "block", marginBottom: "5px" }}>
                Energy Consumption (kWh) *
              </label>
              <input
                type="number"
                id="energy_consumption_kwh"
                step="0.01"
                min="0"
                value={formData.energy_consumption_kwh}
                onChange={(e) => setFormData({ ...formData, energy_consumption_kwh: e.target.value })}
                placeholder="450.75"
                style={{ width: "100%", maxWidth: "300px", padding: "8px" }}
                required
              />
              {formErrors.energy_consumption_kwh && (
                <p style={{ color: "red", marginTop: "5px", fontSize: "14px" }}>{formErrors.energy_consumption_kwh[0]}</p>
              )}
            </div>

            <div style={{ display: "flex", gap: "10px" }}>
              <button
                type="submit"
                disabled={submitting}
                style={{
                  padding: "10px 20px",
                  backgroundColor: submitting ? "#ccc" : "#007bff",
                  color: "white",
                  border: "none",
                  borderRadius: "4px",
                  cursor: submitting ? "not-allowed" : "pointer",
                }}
              >
                {submitting ? (editingEbill ? "Updating..." : "Creating...") : (editingEbill ? "Update" : "Create")}
              </button>
              <button
                type="button"
                onClick={handleCancel}
                style={{
                  padding: "10px 20px",
                  backgroundColor: "#6c757d",
                  color: "white",
                  border: "none",
                  borderRadius: "4px",
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Ebills Table */}
      {ebills.length === 0 ? (
        <p>No ebills found for this property. Click "Add New Ebill" to add one.</p>
      ) : (
        <table border={1} style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ backgroundColor: "#f5f5f5" }}>
              <th style={{ padding: "10px", textAlign: "left" }}>Date</th>
              <th style={{ padding: "10px", textAlign: "right" }}>Energy Consumption (kWh)</th>
              <th style={{ padding: "10px", textAlign: "right" }}>Cost (₪)</th>
              <th style={{ padding: "10px", textAlign: "center" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {ebills.map((ebill) => (
              <tr key={ebill.id}>
                <td style={{ padding: "10px" }}>{formatEbillDateShort(ebill.date)}</td>
                <td style={{ padding: "10px", textAlign: "right" }}>{ebill.energy_consumption_kwh.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td style={{ padding: "10px", textAlign: "right" }}>{formatCurrency(ebill.value)}</td>
                <td style={{ padding: "10px", textAlign: "center" }}>
                  <button
                    onClick={() => handleEditClick(ebill)}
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
                    onClick={() => handleDelete(ebill.id, ebill.date)}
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

export default PropertyEbillsView;

