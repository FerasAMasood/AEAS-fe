import React, { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { validateDateFormat } from "../../utils/ebillUtils";
import { useNotification } from "../../contexts/NotificationContext";
import "./forms.css";

interface Property {
  id: number;
  property_name: string;
}

interface Ebill {
  id: number;
  property_id: number;
  date: string;
  value: number;
  energy_consumption_kwh: number;
}

interface ValidationErrors {
  property_id?: string[];
  date?: string[];
  value?: string[];
  energy_consumption_kwh?: string[];
  [key: string]: string[] | undefined;
}

const EditEbillForm: React.FC = () => {
  const navigate = useNavigate();
  const { showNotification } = useNotification();
  const { id } = useParams<{ id: string }>();
  const [properties, setProperties] = useState<Property[]>([]);
  const [ebill, setEbill] = useState<Ebill | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [serverErrors, setServerErrors] = useState<ValidationErrors>({});

  const [formData, setFormData] = useState({
    property_id: "",
    date: "",
    value: "",
    energy_consumption_kwh: "",
  });

  const token =
    "eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJhdWQiOiIxIiwianRpIjoiOGE2Y2Y3Y2VhZjI3YWFkOTIyNjJjYjEzY2YzZGI5ZDBkN2UyODFmYTM5NTRlZjY2OWJkY2I5ZDhhOTgyNTg5Y2E1ZTdkYmMxMmUzODA2MGIiLCJpYXQiOjE2OTQ5NTg5NzQuNDQ3Nzc4LCJuYmYiOjE2OTQ5NTg5NzQuNDQ3NzgxLCJleHAiOjE3MjY1ODEzNzQuMjQ5MDk1LCJzdWIiOiIxIiwic2NvcGVzIjpbXX0.Pbw0AMwbaGC5649kvRb5vujvimC4qPWzPtUtgJdhJ1CqiX49_QBgyzlV8rdioXs9Id2twHMOJr4QcehHbmPPiN4aAlVj7xVEcBJjv4ZA2XLpr3SCeqlJpTT87CY9cSA8lRgy2OS22_kvzX0gvT65eAcqzjQXiyFVEGTLOCZ1jSj9DqtrxrqowwRIzuDmmkmeFZeafUTIXxBLjFsh7Tvo4zTPMSjYE2R12CqzPzQWqGj8gZYzkipG2vRPoI5DxUbC_0ZNgRPmca-ZOnCbhUdTdLSz1tpuqlXiCa9B174YR6FqVsZ_SkfWKV-KOr4N1Ixpk4gkok-GJ2786vaAGAHKrTx58mYrcU0Kk5PYAW_ix9mfqpLdFa_EY68Kqd_NfGvSqEBXRYlyeaMgMfZnDVyxiIu7M2Sr7n8yUrn-ZlNj5eUvnSX595LMqkgw2eoojBzCppG8XzU3AjbkNJtGkxS7aUJelpPFXK6BN71E35HvjEWwbpBsbjVF8LwME_nrt8TF5tCY9gyBosL-HRZVV379qzAhYvamn58XQn5XePJn2zPdBzNviR3SOswBRxkglQMalOCv7LOVsUyjh4tvTPhdQqUuO_c63Eu8tmBat71BCWfIdOxEu-GYeKmOdaRLhTQBjl-WHN83nzJyD9xx3xQFAqA_U3QQZLvNf29nEdlvsDs";

  useEffect(() => {
    // Load properties
    fetch("http://localhost:8000/api/properties", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    })
      .then((res) => res.json())
      .then((data) => setProperties(data))
      .catch((err) => console.error("Error loading properties:", err));

    // Load ebill
    if (id) {
      fetch(`http://localhost:8000/api/ebills/${id}`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      })
        .then((res) => {
          if (!res.ok) {
            throw new Error("Failed to load ebill");
          }
          return res.json();
        })
        .then((data) => {
          setEbill(data);
          setFormData({
            property_id: data.property_id.toString(),
            date: data.date,
            value: data.value.toString(),
            energy_consumption_kwh: data.energy_consumption_kwh?.toString() ?? "",
          });
          setLoading(false);
        })
        .catch((err) => {
          console.error("Error loading ebill:", err);
          showNotification("Failed to load ebill", 'error');
          navigate("/ebills");
        });
    }
  }, [id, navigate, showNotification]);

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

    if (!validateForm() || !id) {
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch(`http://localhost:8000/api/ebills/${id}`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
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
          showNotification(data.message || "Failed to update ebill", 'error');
        }
        setSubmitting(false);
        return;
      }

      showNotification("Ebill updated successfully!", 'success');
      navigate("/ebills");
    } catch (error: any) {
      console.error("Error updating ebill:", error);
      showNotification(error?.message ?? "Failed to update ebill", 'error');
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

  if (!ebill) {
    return <div className="page"><p>Ebill not found</p></div>;
  }

  return (
    <div className="page">
      <h2>Edit Electricity Bill</h2>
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
          {submitting ? "Updating..." : "Update Ebill"}
        </button>
      </form>
    </div>
  );
};

export default EditEbillForm;

