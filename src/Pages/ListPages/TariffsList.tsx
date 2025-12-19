import React, { useState, useEffect, useCallback } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { MdAdd } from "react-icons/md";
import { formatCurrency } from "../../utils/ebillUtils";
import { useNotification } from "../../contexts/NotificationContext";
import { listTariffs, deleteTariff, type Tariff, api } from "../../api";

interface Report {
  id: number;
  report_title: string;
}

interface EnergySource {
  id: number;
  name: string;
  unit: string;
}

const TariffsList: React.FC = () => {
  const [searchParams] = useSearchParams();
  const reportIdFromUrl = searchParams.get('report_id');
  const [tariffs, setTariffs] = useState<Tariff[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [energySources, setEnergySources] = useState<EnergySource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedReportId, setSelectedReportId] = useState<string>(reportIdFromUrl || "");
  const navigate = useNavigate();
  const { showNotification } = useNotification();

  useEffect(() => {
    loadReports();
    loadEnergySources();
    // Set initial report filter from URL if present
    if (reportIdFromUrl) {
      setSelectedReportId(reportIdFromUrl);
    }
  }, [reportIdFromUrl]);

  const loadReports = async () => {
    try {
      const response = await api.get('/reports');
      setReports(response.data.data || response.data || []);
    } catch (err: any) {
      console.error("Error loading reports:", err);
    }
  };

  const loadEnergySources = async () => {
    try {
      const response = await api.get('/energy-sources');
      setEnergySources(response.data.data || response.data || []);
    } catch (err: any) {
      console.error("Error loading energy sources:", err);
    }
  };

  const loadTariffs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const reportId = selectedReportId ? parseInt(selectedReportId) : undefined;
      const data = await listTariffs(reportId);
      setTariffs(data);
    } catch (err: any) {
      setError(err?.message ?? "Failed to load tariffs");
      showNotification(err?.message ?? "Failed to load tariffs", 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedReportId, showNotification]);

  useEffect(() => {
    loadTariffs();
  }, [loadTariffs]);

  const handleDelete = async (id: number, sourceName: string) => {
    if (!window.confirm(`Are you sure you want to delete the tariff for ${sourceName}?`)) {
      return;
    }

    try {
      await deleteTariff(id);
      showNotification("Tariff deleted successfully!", 'success');
      loadTariffs();
    } catch (err: any) {
      showNotification(err?.message ?? "Failed to delete tariff", 'error');
    }
  };

  const getSourceName = (tariff: Tariff): string => {
    if (tariff.source?.name) return tariff.source.name;
    const source = energySources.find(s => s.id === tariff.source_id);
    return source?.name || `Source #${tariff.source_id}`;
  };

  const getSourceUnit = (tariff: Tariff): string => {
    if (tariff.source?.unit) return tariff.source.unit;
    const source = energySources.find(s => s.id === tariff.source_id);
    return source?.unit || '';
  };

  const getReportName = (tariff: Tariff): string => {
    if (tariff.report?.report_title) return tariff.report.report_title;
    const report = reports.find(r => r.id === tariff.report_id);
    return report?.report_title || `Report #${tariff.report_id}`;
  };

  if (loading && tariffs.length === 0) {
    return <div className="page"><p>Loading tariffs...</p></div>;
  }

  return (
    <div className="page">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
        <h2>Energy Source Tariffs</h2>
        <div style={{ display: "flex", gap: "10px" }}>
          <Link className="add-entry" to="/tariffs/add">
            <MdAdd /> Add Tariff
          </Link>
          <Link className="add-entry" to="/tariffs/bulk" style={{ backgroundColor: "#28a745" }}>
            <MdAdd /> Bulk Add
          </Link>
        </div>
      </div>

      {error && <div style={{ color: "red", marginBottom: "15px" }}>{error}</div>}

      {/* Filters */}
      <div style={{ marginBottom: "20px", display: "flex", gap: "15px", alignItems: "center" }}>
        <div>
          <label htmlFor="report-filter" style={{ marginRight: "10px" }}>
            Filter by Report:
          </label>
          <select
            id="report-filter"
            value={selectedReportId}
            onChange={(e) => setSelectedReportId(e.target.value)}
            style={{ padding: "5px 10px", minWidth: "200px" }}
          >
            <option value="">All Reports</option>
            {reports.map((report) => (
              <option key={report.id} value={report.id}>
                {report.report_title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      {tariffs.length === 0 ? (
        <p>No tariffs found. <Link to="/tariffs/add">Add your first tariff</Link></p>
      ) : (
        <table border={1} style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ backgroundColor: "#f5f5f5" }}>
              <th style={{ padding: "10px", textAlign: "left" }}>Report</th>
              <th style={{ padding: "10px", textAlign: "left" }}>Energy Source</th>
              <th style={{ padding: "10px", textAlign: "left" }}>Unit</th>
              <th style={{ padding: "10px", textAlign: "right" }}>Unit Cost (₪)</th>
              <th style={{ padding: "10px", textAlign: "center" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {tariffs.map((tariff) => (
              <tr key={tariff.id}>
                <td style={{ padding: "10px" }}>{getReportName(tariff)}</td>
                <td style={{ padding: "10px" }}>{getSourceName(tariff)}</td>
                <td style={{ padding: "10px" }}>{getSourceUnit(tariff)}</td>
                <td style={{ padding: "10px", textAlign: "right" }}>{formatCurrency(tariff.unit_cost)}</td>
                <td style={{ padding: "10px", textAlign: "center" }}>
                  <button
                    onClick={() => navigate(`/tariffs/edit/${tariff.id}`)}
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
                    onClick={() => handleDelete(tariff.id, getSourceName(tariff))}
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

export default TariffsList;

