import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useNotification } from "../../contexts/NotificationContext";
import { bulkStoreTariffs } from "../../api";
import { api } from "../../api";
import "./forms.css";

interface Report {
  id: number;
  report_title: string;
}

interface EnergySource {
  id: number;
  name: string;
  unit: string;
}

interface TariffRow {
  source_id: string;
  unit_cost: string;
}

interface ValidationErrors {
  report_id?: string[];
  tariffs?: string[];
  [key: string]: string[] | undefined;
}

const BulkTariffForm: React.FC = () => {
  const navigate = useNavigate();
  const { showNotification } = useNotification();
  const [reports, setReports] = useState<Report[]>([]);
  const [energySources, setEnergySources] = useState<EnergySource[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [serverErrors, setServerErrors] = useState<ValidationErrors>({});

  const [formData, setFormData] = useState({
    report_id: "",
    tariffs: [{ source_id: "", unit_cost: "" }] as TariffRow[],
  });

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get('/reports').then(res => res.data.data || res.data || []),
      api.get('/energy-sources').then(res => res.data.data || res.data || [])
    ])
      .then(([reportsData, sourcesData]) => {
        setReports(reportsData);
        setEnergySources(sourcesData);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Error loading data:", err);
        showNotification("Failed to load reports or energy sources", 'error');
        setLoading(false);
      });
  }, [showNotification]);

  const addRow = () => {
    setFormData({
      ...formData,
      tariffs: [...formData.tariffs, { source_id: "", unit_cost: "" }],
    });
  };

  const removeRow = (index: number) => {
    if (formData.tariffs.length > 1) {
      setFormData({
        ...formData,
        tariffs: formData.tariffs.filter((_, i) => i !== index),
      });
    }
  };

  const updateRow = (index: number, field: keyof TariffRow, value: string) => {
    const newTariffs = [...formData.tariffs];
    newTariffs[index] = { ...newTariffs[index], [field]: value };
    setFormData({ ...formData, tariffs: newTariffs });
  };

  const validateForm = (): boolean => {
    const newErrors: ValidationErrors = {};

    if (!formData.report_id) {
      newErrors.report_id = ["Report is required"];
    }

    const tariffErrors: string[] = [];
    formData.tariffs.forEach((tariff, index) => {
      if (!tariff.source_id) {
        tariffErrors.push(`Row ${index + 1}: Energy source is required`);
      }

      if (!tariff.unit_cost) {
        tariffErrors.push(`Row ${index + 1}: Unit cost is required`);
      } else {
        const numValue = parseFloat(tariff.unit_cost);
        if (isNaN(numValue) || numValue < 0) {
          tariffErrors.push(`Row ${index + 1}: Unit cost must be a number >= 0`);
        }
      }
    });

    if (tariffErrors.length > 0) {
      newErrors.tariffs = tariffErrors;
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
      await bulkStoreTariffs({
        report_id: parseInt(formData.report_id),
        tariffs: formData.tariffs.map((tariff) => ({
          source_id: parseInt(tariff.source_id),
          unit_cost: parseFloat(tariff.unit_cost),
        })),
      });

      showNotification("Tariffs created successfully!", 'success');
      setFormData({
        report_id: "",
        tariffs: [{ source_id: "", unit_cost: "" }],
      });
      setErrors({});
      setServerErrors({});
      navigate("/tariffs");
    } catch (error: any) {
      console.error("Error creating tariffs:", error);
      if (error.response?.status === 422) {
        setServerErrors(error.response.data.errors || {});
      } else {
        showNotification(error?.message ?? "Failed to create tariffs", 'error');
      }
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
      <h2>Bulk Add Energy Source Tariffs</h2>
      <button onClick={() => navigate(-1)} style={{ marginBottom: "20px" }}>
        Back
      </button>

      <form onSubmit={handleSubmit} className="form">
        <div className="input-group">
          <label htmlFor="report_id">Report *</label>
          <select
            id="report_id"
            value={formData.report_id}
            onChange={(e) => setFormData({ ...formData, report_id: e.target.value })}
          >
            <option value="">Select a report</option>
            {reports.map((report) => (
              <option key={report.id} value={report.id}>
                {report.report_title}
              </option>
            ))}
          </select>
          {getError("report_id") && (
            <p className="form-error">{getError("report_id")}</p>
          )}
        </div>

        <div style={{ marginTop: "20px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
            <h3>Tariffs</h3>
            <button type="button" onClick={addRow} style={{ padding: "5px 15px" }}>
              Add Row
            </button>
          </div>

          {formData.tariffs.map((tariff, index) => (
            <div key={index} style={{ border: "1px solid #ddd", padding: "15px", marginBottom: "10px", borderRadius: "5px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                <strong>Row {index + 1}</strong>
                {formData.tariffs.length > 1 && (
                  <button type="button" onClick={() => removeRow(index)} style={{ padding: "5px 10px", backgroundColor: "#dc3545", color: "white", border: "none", borderRadius: "3px", cursor: "pointer" }}>
                    Remove
                  </button>
                )}
              </div>

              <div className="input-group">
                <label htmlFor={`source_id_${index}`}>Energy Source *</label>
                <select
                  id={`source_id_${index}`}
                  value={tariff.source_id}
                  onChange={(e) => updateRow(index, "source_id", e.target.value)}
                >
                  <option value="">Select an energy source</option>
                  {energySources.map((source) => (
                    <option key={source.id} value={source.id}>
                      {source.name} ({source.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div className="input-group">
                <label htmlFor={`unit_cost_${index}`}>Unit Cost (₪) *</label>
                <input
                  type="number"
                  id={`unit_cost_${index}`}
                  step="0.01"
                  min="0"
                  value={tariff.unit_cost}
                  onChange={(e) => updateRow(index, "unit_cost", e.target.value)}
                  placeholder="0.50"
                />
              </div>
            </div>
          ))}

          {getError("tariffs") && (
            <div className="form-error">
              {errors.tariffs?.map((error, idx) => (
                <p key={idx}>{error}</p>
              ))}
            </div>
          )}
        </div>

        <button type="submit" disabled={submitting} className="btn btn-primary" style={{ marginTop: "20px" }}>
          {submitting ? "Creating..." : "Create Tariffs"}
        </button>
      </form>
    </div>
  );
};

export default BulkTariffForm;

