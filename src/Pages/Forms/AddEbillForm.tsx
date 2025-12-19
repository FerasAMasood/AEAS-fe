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

interface ValidationErrors {
  property_id?: string[];
  date?: string[];
  value?: string[];
  energy_consumption_kwh?: string[];
  [key: string]: string[] | undefined;
}

const AddEbillForm: React.FC = () => {
  const navigate = useNavigate();
  const { showNotification } = useNotification();
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [serverErrors, setServerErrors] = useState<ValidationErrors>({});

  const [formData, setFormData] = useState({
    property_id: "",
    date: getCurrentMonth(),
    value: "",
    energy_consumption_kwh: "",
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

  const validateForm = (): boolean => {
    const newErrors: ValidationErrors = {};

    if (!formData.property_id) {
      newErrors.property_id = ["Property is required"];
    }

    if (!formData.date) {
      newErrors.date = ["Date is required"];
    } else if (!validateDateFormat(formData.date)) {
      newErrors.date = ["Date must be in YYYY-MM format"];
    }

    if (!formData.value) {
      newErrors.value = ["Value is required"];
    } else {
      const numValue = parseFloat(formData.value);
      if (isNaN(numValue) || numValue < 0) {
        newErrors.value = ["Value must be a number greater than or equal to 0"];
      }
    }

    if (formData.energy_consumption_kwh) {
      const numEnergy = parseFloat(formData.energy_consumption_kwh);
      if (isNaN(numEnergy) || numEnergy < 0) {
        newErrors.energy_consumption_kwh = ["Energy consumption must be a number greater than or equal to 0"];
      }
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
      const response = await fetch(`${getApiUrl()}/ebills`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          property_id: parseInt(formData.property_id),
          date: formData.date,
          value: parseFloat(formData.value),
          energy_consumption_kwh: parseFloat(formData.energy_consumption_kwh),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (response.status === 422) {
          setServerErrors(data.errors || {});
        } else {
          showNotification(data.message || "Failed to create ebill", 'error');
        }
        return;
      }

      showNotification("Ebill created successfully!", 'success');
      // Reset form and submitting state before navigation
      setFormData({
        property_id: "",
        date: getCurrentMonth(),
        value: "",
        energy_consumption_kwh: "",
      });
      setErrors({});
      setServerErrors({});
      navigate("/ebills");
    } catch (error: any) {
      console.error("Error creating ebill:", error);
      showNotification(error?.message ?? "Failed to create ebill", 'error');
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
      <h2>Add Electricity Bill</h2>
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

        <div className="input-group">
          <label htmlFor="date">Date (YYYY-MM) *</label>
          <input
            type="month"
            id="date"
            value={formData.date}
            onChange={(e) => {
              const value = e.target.value;
              // Convert YYYY-MM-DD to YYYY-MM if needed
              const monthValue = value.substring(0, 7);
              setFormData({ ...formData, date: monthValue });
            }}
            placeholder="2024-01"
          />
          {getError("date") && (
            <p className="form-error">{getError("date")}</p>
          )}
        </div>

        <div className="input-group">
          <label htmlFor="value">Cost (₪) *</label>
          <input
            type="number"
            id="value"
            step="0.01"
            min="0"
            value={formData.value}
            onChange={(e) => setFormData({ ...formData, value: e.target.value })}
            placeholder="1500.50"
          />
          {getError("value") && (
            <p className="form-error">{getError("value")}</p>
          )}
        </div>

        <div className="input-group">
          <label htmlFor="energy_consumption_kwh">Energy Consumption (kWh)</label>
          <input
            type="number"
            id="energy_consumption_kwh"
            step="0.01"
            min="0"
            value={formData.energy_consumption_kwh}
            onChange={(e) => setFormData({ ...formData, energy_consumption_kwh: e.target.value })}
            placeholder="450.75"
          />
          {getError("energy_consumption_kwh") && (
            <p className="form-error">{getError("energy_consumption_kwh")}</p>
          )}
        </div>

        <button type="submit" disabled={submitting} className="btn btn-primary">
          {submitting ? "Creating..." : "Create Ebill"}
        </button>
      </form>
    </div>
  );
};

export default AddEbillForm;

