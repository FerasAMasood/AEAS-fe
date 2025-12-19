import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { validateDateFormat, getCurrentMonth } from "../../utils/ebillUtils";
import { useNotification } from "../../contexts/NotificationContext";
import { getApiUrl } from "../../utils/apiConfig";
import { getAuthHeaders } from "../../utils/auth";
import "./forms.css";

interface Property {
  id: number;
  property_name: string;
}

interface EbillRow {
  date: string;
  value: string;
  energy_consumption_kwh: string;
}

interface ValidationErrors {
  property_id?: string[];
  ebills?: string[];
  [key: string]: string[] | undefined;
}

const BulkEbillForm: React.FC = () => {
  const navigate = useNavigate();
  const { showNotification } = useNotification();
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [serverErrors, setServerErrors] = useState<ValidationErrors>({});

  const [formData, setFormData] = useState({
    property_id: "",
    ebills: [{ date: getCurrentMonth(), value: "", energy_consumption_kwh: "" }] as EbillRow[],
  });

  useEffect(() => {
    setLoading(true);
    fetch(`${getApiUrl()}/properties`, {
      method: "GET",
      headers: getAuthHeaders(),
    })
      .then((res) => res.json())
      .then((data) => {
        setProperties(data);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Error loading properties:", err);
        setLoading(false);
      });
  }, []);

  const addRow = () => {
    setFormData({
      ...formData,
      ebills: [...formData.ebills, { date: getCurrentMonth(), value: "", energy_consumption_kwh: "" }],
    });
  };

  const removeRow = (index: number) => {
    if (formData.ebills.length > 1) {
      setFormData({
        ...formData,
        ebills: formData.ebills.filter((_, i) => i !== index),
      });
    }
  };

  const updateRow = (index: number, field: keyof EbillRow, value: string) => {
    const newEbills = [...formData.ebills];
    newEbills[index] = { ...newEbills[index], [field]: value };
    setFormData({ ...formData, ebills: newEbills });
  };

  const validateForm = (): boolean => {
    const newErrors: ValidationErrors = {};

    if (!formData.property_id) {
      newErrors.property_id = ["Property is required"];
    }

    const ebillErrors: string[] = [];
    formData.ebills.forEach((ebill, index) => {
      if (!ebill.date) {
        ebillErrors.push(`Row ${index + 1}: Date is required`);
      } else if (!validateDateFormat(ebill.date)) {
        ebillErrors.push(`Row ${index + 1}: Date must be in YYYY-MM format`);
      }

      if (!ebill.value) {
        ebillErrors.push(`Row ${index + 1}: Cost is required`);
      } else {
        const numValue = parseFloat(ebill.value);
        if (isNaN(numValue) || numValue < 0) {
          ebillErrors.push(`Row ${index + 1}: Cost must be a number >= 0`);
        }
      }

      if (ebill.energy_consumption_kwh) {
        const numEnergy = parseFloat(ebill.energy_consumption_kwh);
        if (isNaN(numEnergy) || numEnergy < 0) {
          ebillErrors.push(`Row ${index + 1}: Energy consumption must be a number >= 0`);
        }
      }
    });

    if (ebillErrors.length > 0) {
      newErrors.ebills = ebillErrors;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerErrors({});

    if (!validateForm()) {
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        property_id: parseInt(formData.property_id),
        ebills: formData.ebills.map((ebill) => ({
          date: ebill.date,
          value: parseFloat(ebill.value),
          energy_consumption_kwh: ebill.energy_consumption_kwh ? parseFloat(ebill.energy_consumption_kwh) : null,
        })),
      };

      const response = await fetch(`${getApiUrl()}/ebills/bulk`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        if (response.status === 422) {
          setServerErrors(data.errors || {});
        } else {
          showNotification(data.message || "Failed to create ebills", 'error');
        }
        setSubmitting(false);
        return;
      }

      showNotification(`Successfully created/updated ${formData.ebills.length} ebill(s)!`, 'success');
      navigate("/ebills");
    } catch (error: any) {
      console.error("Error creating ebills:", error);
      showNotification(error?.message ?? "Failed to create ebills", 'error');
      setSubmitting(false);
      return;
    } finally {
      setSubmitting(false);
    }
  };

  const getError = (field: string): string | undefined => {
    return errors[field]?.[0] || serverErrors[field]?.[0];
  };

  if (loading) {
    return <div className="page"><p>Loading...</p></div>;
  }

  return (
    <div className="page">
      <h2>Bulk Add Electricity Bills</h2>
      <button onClick={() => navigate(-1)} style={{ marginBottom: "20px" }}>
        Back
      </button>

      <form onSubmit={handleSubmit} className="form">
        <div className="input-group">
          <label htmlFor="property_id">Property *</label>
          <select
            id="property_id"
            value={formData.property_id}
            onChange={(e) => setFormData({ ...formData, property_id: e.target.value })}
          >
            <option value="">Select a property</option>
            {properties.map((prop) => (
              <option key={prop.id} value={prop.id}>
                {prop.property_name}
              </option>
            ))}
          </select>
          {getError("property_id") && (
            <p className="form-error">{getError("property_id")}</p>
          )}
        </div>

        <div style={{ marginTop: "20px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "15px" }}>
            <h3>Ebill Entries</h3>
            <button type="button" onClick={addRow} style={{ padding: "5px 15px" }}>
              + Add Row
            </button>
          </div>

          {getError("ebills") && (
            <div style={{ color: "red", marginBottom: "15px" }}>
              {errors.ebills?.map((err, i) => (
                <p key={i} className="form-error">{err}</p>
              ))}
            </div>
          )}

          <table border={1} style={{ width: "100%", borderCollapse: "collapse", marginBottom: "15px" }}>
            <thead>
              <tr style={{ backgroundColor: "#f5f5f5" }}>
                <th style={{ padding: "10px", textAlign: "left" }}>Date (YYYY-MM)</th>
                <th style={{ padding: "10px", textAlign: "left" }}>Cost (₪)</th>
                <th style={{ padding: "10px", textAlign: "left" }}>Energy Consumption (kWh)</th>
                <th style={{ padding: "10px", textAlign: "center" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {formData.ebills.map((ebill, index) => (
                <tr key={index}>
                  <td style={{ padding: "10px" }}>
                    <input
                      type="month"
                      value={ebill.date}
                      onChange={(e) => {
                        const value = e.target.value;
                        const monthValue = value.substring(0, 7);
                        updateRow(index, "date", monthValue);
                      }}
                      style={{ width: "100%", padding: "5px" }}
                    />
                  </td>
                  <td style={{ padding: "10px" }}>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={ebill.value}
                      onChange={(e) => updateRow(index, "value", e.target.value)}
                      placeholder="1500.50"
                      style={{ width: "100%", padding: "5px" }}
                    />
                  </td>
                  <td style={{ padding: "10px" }}>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={ebill.energy_consumption_kwh}
                      onChange={(e) => updateRow(index, "energy_consumption_kwh", e.target.value)}
                      placeholder="450.75"
                      style={{ width: "100%", padding: "5px" }}
                    />
                  </td>
                  <td style={{ padding: "10px", textAlign: "center" }}>
                    {formData.ebills.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeRow(index)}
                        style={{
                          padding: "5px 10px",
                          backgroundColor: "#dc3545",
                          color: "white",
                          border: "none",
                          borderRadius: "3px",
                          cursor: "pointer",
                        }}
                      >
                        Remove
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <button type="submit" disabled={submitting} className="btn btn-primary">
          {submitting ? "Submitting..." : `Submit ${formData.ebills.length} Ebill(s)`}
        </button>
      </form>
    </div>
  );
};

export default BulkEbillForm;

