import React, { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useNotification } from "../../contexts/NotificationContext";
import { fetchTariff, updateTariff } from "../../api";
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

interface ValidationErrors {
  report_id?: string[];
  source_id?: string[];
  unit_cost?: string[];
  [key: string]: string[] | undefined;
}

const EditTariffForm: React.FC = () => {
  const navigate = useNavigate();
  const { showNotification } = useNotification();
  const { id } = useParams<{ id: string }>();
  const [reports, setReports] = useState<Report[]>([]);
  const [energySources, setEnergySources] = useState<EnergySource[]>([]);
  const [tariff, setTariff] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [serverErrors, setServerErrors] = useState<ValidationErrors>({});

  const [formData, setFormData] = useState({
    report_id: "",
    source_id: "",
    unit_cost: "",
  });

  useEffect(() => {
    // Load reports and energy sources
    Promise.all([
      api.get('/reports').then(res => res.data.data || res.data || []),
      api.get('/energy-sources').then(res => res.data.data || res.data || [])
    ])
      .then(([reportsData, sourcesData]) => {
        setReports(reportsData);
        setEnergySources(sourcesData);
      })
      .catch((err) => console.error("Error loading data:", err));

    // Load tariff
    if (id) {
      fetchTariff(parseInt(id))
        .then((data) => {
          setTariff(data);
          setFormData({
            report_id: data.report_id.toString(),
            source_id: data.source_id.toString(),
            unit_cost: data.unit_cost.toString(),
          });
          setLoading(false);
        })
        .catch((err) => {
          console.error("Error loading tariff:", err);
          showNotification("Failed to load tariff", 'error');
          navigate("/tariffs");
        });
    }
  }, [id, navigate, showNotification]);

  const validateForm = (): boolean => {
    const newErrors: ValidationErrors = {};

    if (!formData.report_id) {
      newErrors.report_id = ["Report is required"];
    }

    if (!formData.source_id) {
      newErrors.source_id = ["Energy source is required"];
    }

    if (!formData.unit_cost) {
      newErrors.unit_cost = ["Unit cost is required"];
    } else {
      const numValue = parseFloat(formData.unit_cost);
      if (isNaN(numValue) || numValue < 0) {
        newErrors.unit_cost = ["Unit cost must be a number greater than or equal to 0"];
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
      await updateTariff(parseInt(id), {
        report_id: parseInt(formData.report_id),
        source_id: parseInt(formData.source_id),
        unit_cost: parseFloat(formData.unit_cost),
      });

      showNotification("Tariff updated successfully!", 'success');
      navigate("/tariffs");
    } catch (error: any) {
      console.error("Error updating tariff:", error);
      if (error.response?.status === 422) {
        setServerErrors(error.response.data.errors || {});
      } else {
        showNotification(error?.message ?? "Failed to update tariff", 'error');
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

  if (!tariff) {
    return <div className="page"><p>Tariff not found</p></div>;
  }

  return (
    <div className="page">
      <h2>Edit Energy Source Tariff</h2>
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

        <div className="input-group">
          <label htmlFor="source_id">Energy Source *</label>
          <select
            id="source_id"
            value={formData.source_id}
            onChange={(e) => setFormData({ ...formData, source_id: e.target.value })}
          >
            <option value="">Select an energy source</option>
            {energySources.map((source) => (
              <option key={source.id} value={source.id}>
                {source.name} ({source.unit})
              </option>
            ))}
          </select>
          {getError("source_id") && (
            <p className="form-error">{getError("source_id")}</p>
          )}
        </div>

        <div className="input-group">
          <label htmlFor="unit_cost">Unit Cost (₪) *</label>
          <input
            type="number"
            id="unit_cost"
            step="0.01"
            min="0"
            value={formData.unit_cost}
            onChange={(e) => setFormData({ ...formData, unit_cost: e.target.value })}
            placeholder="0.50"
          />
          {getError("unit_cost") && (
            <p className="form-error">{getError("unit_cost")}</p>
          )}
        </div>

        <button type="submit" disabled={submitting} className="btn btn-primary">
          {submitting ? "Updating..." : "Update Tariff"}
        </button>
      </form>
    </div>
  );
};

export default EditTariffForm;

