import React, { useState, useEffect, useRef } from "react";
import { useParams, Link } from "react-router-dom";
import "./view-page.css";
import ElectricalDevicesList from "../../Components/ElectricalDevicesList";
import { getAuthHeaders } from "../../utils/auth";
import { useNotification } from "../../contexts/NotificationContext";
import PageTitle from "../../Components/PageTitle";
import { api } from "../../api";
import { getApiUrl } from "../../utils/apiConfig";

const PropertyView = ()=>{
    const { id } = useParams<{ id: string }>();
    const { showNotification } = useNotification();
    const [property, setProperty] = useState<{ property_name: string } | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const devicesListRef = useRef<{ save: () => Promise<void> }>(null);
    
    // Electricity Balance Modal State
    const [showBalanceModal, setShowBalanceModal] = useState(false);
    const [balanceData, setBalanceData] = useState<Array<{ load_type: string; total_consumption_kwh: number; percentage: number }>>([]);
    const [balanceAnalysis, setBalanceAnalysis] = useState<string | null>(null);
    const [newBalanceData, setNewBalanceData] = useState<Array<{ load_type: string; total_consumption_kwh: number; percentage: number }> | null>(null);
    const [newBalanceAnalysis, setNewBalanceAnalysis] = useState<string | null>(null);
    const [analyzing, setAnalyzing] = useState(false);
    const [storing, setStoring] = useState(false);
    const [editingBalanceAnalysis, setEditingBalanceAnalysis] = useState<string>("");
    const [isBalanceAnalysisFocused, setIsBalanceAnalysisFocused] = useState(false);
    const [savingBalanceAnalysis, setSavingBalanceAnalysis] = useState(false);

    useEffect(() => {
        if (!id) return;
        
        setLoading(true);
        setError(null);
        
        fetch(`${getApiUrl()}/properties/${id}`, {
            method: "GET",
            headers: getAuthHeaders(),
        })
            .then(response => {
                if (!response.ok) {
                    throw new Error("Network response was not ok");
                }
                return response.json();
            })
            .then(data => {
                setProperty(data);
            })
            .catch(err => {
                setError(err?.message ?? "Failed to load property");
            })
            .finally(() => {
                setLoading(false);
            });
    }, [id]);

    const handleSave = async () => {
        if (!devicesListRef.current) {
            showNotification("Devices list is not ready", 'error');
            return;
        }
        
        setSaving(true);
        try {
            await devicesListRef.current.save();
            showNotification("Devices saved successfully!", 'success');
            // Reload balance if modal is open
            if (showBalanceModal) {
                loadBalance();
            }
        } catch (error) {
            console.error("Error saving devices:", error);
        } finally {
            setSaving(false);
        }
    };

    const loadBalance = async () => {
        if (!id) return;

        try {
            const response = await api.get(`/electricity-balance/${id}`);
            if (response.data.balance) {
                setBalanceData(response.data.balance);
            }
            const analysisText = response.data.analysis || "";
            setBalanceAnalysis(analysisText);
            setEditingBalanceAnalysis(analysisText);
        } catch (err: any) {
            console.error("Error loading electricity balance:", err);
            // If no balance exists yet, that's okay
            setBalanceData([]);
            setBalanceAnalysis(null);
            setEditingBalanceAnalysis("");
        }
    };

    const handleBalanceAnalysisChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        setEditingBalanceAnalysis(e.target.value);
    };

    const handleBalanceAnalysisBlur = () => {
        setIsBalanceAnalysisFocused(false);
    };

    const handleSaveBalanceAnalysis = async () => {
        if (!id || !balanceAnalysis || balanceAnalysis.trim() === "") return;
        
        setSavingBalanceAnalysis(true);
        try {
            await api.post(`/electricity-balance/store`, {
                property_id: parseInt(id),
                balance: balanceData,
                analysis: editingBalanceAnalysis,
            });
            setBalanceAnalysis(editingBalanceAnalysis);
            showNotification("Analysis updated successfully!", 'success');
        } catch (err: any) {
            showNotification(err?.message ?? "Failed to save analysis", 'error');
            // Revert to original on error
            setEditingBalanceAnalysis(balanceAnalysis);
        } finally {
            setSavingBalanceAnalysis(false);
        }
    };

    const handleDiscardBalanceAnalysis = () => {
        if (balanceAnalysis) {
            setEditingBalanceAnalysis(balanceAnalysis);
        }
    };

    const handleOpenBalanceModal = () => {
        setShowBalanceModal(true);
        loadBalance();
    };

    const handleCloseBalanceModal = () => {
        setShowBalanceModal(false);
        setNewBalanceData(null);
        setNewBalanceAnalysis(null);
    };

    const handleRefreshBalance = async () => {
        if (!id) return;

        setAnalyzing(true);
        setNewBalanceData(null);
        setNewBalanceAnalysis(null);
        try {
            const response = await api.post(`/electricity-balance/analyze`, {
                property_id: parseInt(id),
            });

            setNewBalanceData(response.data.balance);
            setNewBalanceAnalysis(response.data.analysis);
        } catch (err: any) {
            const errorMessage = err.response?.data?.error || err.message || "Failed to generate electricity balance";
            showNotification(errorMessage, 'error');
        } finally {
            setAnalyzing(false);
        }
    };

    const handleConfirmBalance = async () => {
        if (!id || !newBalanceData || !newBalanceAnalysis) return;

        setStoring(true);
        try {
            await api.post(`/electricity-balance/store`, {
                property_id: parseInt(id),
                balance: newBalanceData,
                analysis: newBalanceAnalysis,
            });

            setBalanceData(newBalanceData);
            setBalanceAnalysis(newBalanceAnalysis);
            setEditingBalanceAnalysis(newBalanceAnalysis);
            setNewBalanceData(null);
            setNewBalanceAnalysis(null);
            showNotification("Electricity balance updated successfully!", 'success');
        } catch (err: any) {
            showNotification(err?.message ?? "Failed to store electricity balance", 'error');
        } finally {
            setStoring(false);
        }
    };

    const handleDiscardBalance = () => {
        setNewBalanceData(null);
        setNewBalanceAnalysis(null);
    };

    if (loading) return <div className="page view-page"><p>Loading…</p></div>;
    if (error) return <div className="page view-page"><p className="text-red-600">{error}</p></div>;
    if (!property) return <div className="page view-page"><p>Property not found.</p></div>;
    
    return (
        <div className="page view-page">
            <PageTitle title={`Property - ${property.property_name}`} />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
                <h2>{property.property_name}</h2>
                <div style={{ display: "flex", gap: "10px" }}>
                    <button
                        onClick={handleOpenBalanceModal}
                        style={{
                            padding: "10px 20px",
                            backgroundColor: "#228B22",
                            color: "white",
                            border: "none",
                            borderRadius: "4px",
                            fontSize: "16px",
                            cursor: "pointer",
                        }}
                    >
                        View Electricity Balance
                    </button>
                    <Link
                        to={`/properties/view/${id}/ebills`}
                        style={{
                            padding: "10px 20px",
                            backgroundColor: "#17a2b8",
                            color: "white",
                            textDecoration: "none",
                            borderRadius: "4px",
                            fontSize: "16px",
                        }}
                    >
                        View Electricity Bills
                    </Link>
                </div>
            </div>
            <ElectricalDevicesList ref={devicesListRef} propertyId={id} />
            <div style={{ marginTop: "20px", padding: "20px", textAlign: "center" }}>
                <button 
                    onClick={handleSave} 
                    disabled={saving}
                    style={{
                        padding: "10px 30px",
                        fontSize: "16px",
                        backgroundColor: saving ? "#ccc" : "#4CAF50",
                        color: "white",
                        border: "none",
                        borderRadius: "4px",
                        cursor: saving ? "not-allowed" : "pointer"
                    }}
                >
                    {saving ? "Saving..." : "Save Devices"}
                </button>
            </div>

            {/* Electricity Balance Modal */}
            {showBalanceModal && (
                <div
                    style={{
                        position: "fixed",
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        backgroundColor: "rgba(0, 0, 0, 0.5)",
                        display: "flex",
                        justifyContent: "center",
                        alignItems: "center",
                        zIndex: 1000,
                    }}
                    onClick={handleCloseBalanceModal}
                >
                    <div
                        style={{
                            backgroundColor: "white",
                            borderRadius: "8px",
                            padding: "30px",
                            maxWidth: "800px",
                            width: "90%",
                            maxHeight: "90vh",
                            overflowY: "auto",
                            position: "relative",
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", borderBottom: "1px solid #ddd", paddingBottom: "15px" }}>
                            <h2 style={{ margin: 0 }}>Electricity Balance</h2>
                            <button
                                onClick={handleCloseBalanceModal}
                                style={{
                                    background: "none",
                                    border: "none",
                                    fontSize: "24px",
                                    cursor: "pointer",
                                    color: "#666",
                                }}
                            >
                                ×
                            </button>
                        </div>

                        <div style={{ marginBottom: "20px", display: "flex", justifyContent: "flex-end" }}>
                            <button
                                onClick={handleRefreshBalance}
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

                        {/* Display current balance table */}
                        {(balanceData.length > 0 || newBalanceData) && (
                            <div style={{ marginBottom: "30px" }}>
                                <h3 style={{ marginBottom: "15px" }}>Electricity Consumption Breakdown by Load Type</h3>
                                <table
                                    style={{
                                        width: "100%",
                                        borderCollapse: "collapse",
                                        border: "1px solid #000",
                                    }}
                                >
                                    <thead>
                                        <tr>
                                            <th
                                                style={{
                                                    backgroundColor: "#228B22",
                                                    color: "#ffffff",
                                                    padding: "12px",
                                                    border: "1px solid #000",
                                                    textAlign: "left",
                                                }}
                                            >
                                                Load Type
                                            </th>
                                            <th
                                                style={{
                                                    backgroundColor: "#228B22",
                                                    color: "#ffffff",
                                                    padding: "12px",
                                                    border: "1px solid #000",
                                                    textAlign: "right",
                                                }}
                                            >
                                                Total Consumption (kWh)
                                            </th>
                                            <th
                                                style={{
                                                    backgroundColor: "#228B22",
                                                    color: "#ffffff",
                                                    padding: "12px",
                                                    border: "1px solid #000",
                                                    textAlign: "right",
                                                }}
                                            >
                                                Percentage (%)
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {(newBalanceData || balanceData).map((row, index) => {
                                            const isTotal = row.load_type === "Total";
                                            return (
                                                <tr key={index}>
                                                    <td
                                                        style={{
                                                            backgroundColor: isTotal ? "#f0f0f0" : "white",
                                                            padding: "10px 12px",
                                                            border: "1px solid #000",
                                                            fontWeight: isTotal ? "bold" : "normal",
                                                        }}
                                                    >
                                                        {row.load_type}
                                                    </td>
                                                    <td
                                                        style={{
                                                            backgroundColor: isTotal ? "#f0f0f0" : "white",
                                                            padding: "10px 12px",
                                                            border: "1px solid #000",
                                                            textAlign: "right",
                                                            fontWeight: isTotal ? "bold" : "normal",
                                                        }}
                                                    >
                                                        {row.total_consumption_kwh.toLocaleString(undefined, {
                                                            minimumFractionDigits: 2,
                                                            maximumFractionDigits: 2,
                                                        })}
                                                    </td>
                                                    <td
                                                        style={{
                                                            backgroundColor: isTotal ? "#f0f0f0" : "white",
                                                            padding: "10px 12px",
                                                            border: "1px solid #000",
                                                            textAlign: "right",
                                                            fontWeight: isTotal ? "bold" : "normal",
                                                        }}
                                                    >
                                                        {row.percentage}%
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        {/* Display current analysis */}
                        {balanceAnalysis && balanceAnalysis.trim() !== "" && !newBalanceAnalysis && (
                            <div style={{ marginBottom: "20px" }}>
                                <h4 style={{ marginTop: 0, marginBottom: "10px" }}>Analysis:</h4>
                                <textarea
                                    value={editingBalanceAnalysis}
                                    onChange={handleBalanceAnalysisChange}
                                    onFocus={() => setIsBalanceAnalysisFocused(true)}
                                    onBlur={handleBalanceAnalysisBlur}
                                    disabled={savingBalanceAnalysis}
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
                                        border: isBalanceAnalysisFocused ? "1px solid #007bff" : "none",
                                        boxShadow: isBalanceAnalysisFocused ? "0 0 0 0.2rem rgba(0, 123, 255, 0.25)" : "none",
                                        outline: "none",
                                        resize: "vertical",
                                        cursor: isBalanceAnalysisFocused ? "text" : "pointer",
                                        transition: "border 0.15s ease-in-out, box-shadow 0.15s ease-in-out",
                                    }}
                                    placeholder="Click to edit analysis..."
                                />
                                {editingBalanceAnalysis !== balanceAnalysis && (
                                    <div style={{ display: "flex", gap: "10px", marginTop: "10px" }}>
                                        <button
                                            onClick={handleSaveBalanceAnalysis}
                                            disabled={savingBalanceAnalysis}
                                            style={{
                                                padding: "8px 16px",
                                                backgroundColor: savingBalanceAnalysis ? "#ccc" : "#28a745",
                                                color: "white",
                                                border: "none",
                                                borderRadius: "4px",
                                                cursor: savingBalanceAnalysis ? "not-allowed" : "pointer",
                                                fontSize: "14px",
                                            }}
                                        >
                                            {savingBalanceAnalysis ? "Saving..." : "Save"}
                                        </button>
                                        <button
                                            onClick={handleDiscardBalanceAnalysis}
                                            disabled={savingBalanceAnalysis}
                                            style={{
                                                padding: "8px 16px",
                                                backgroundColor: "#6c757d",
                                                color: "white",
                                                border: "none",
                                                borderRadius: "4px",
                                                cursor: savingBalanceAnalysis ? "not-allowed" : "pointer",
                                                fontSize: "14px",
                                            }}
                                        >
                                            Discard
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Display new analysis preview */}
                        {newBalanceAnalysis && (
                            <div style={{ marginTop: "20px" }}>
                                <div style={{ padding: "15px", backgroundColor: "#e7f3ff", borderRadius: "4px", border: "1px solid #b3d9ff", marginBottom: "15px" }}>
                                    <h4 style={{ marginTop: 0, marginBottom: "10px", color: "#0066cc" }}>New Analysis Preview:</h4>
                                    <p style={{ margin: 0, lineHeight: "1.6", color: "#333" }}>{newBalanceAnalysis}</p>
                                </div>
                                <div style={{ display: "flex", gap: "10px" }}>
                                    <button
                                        onClick={handleConfirmBalance}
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
                                        onClick={handleDiscardBalance}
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

                        {!balanceData.length && !newBalanceData && (
                            <p style={{ color: "#666", fontStyle: "italic", textAlign: "center", padding: "20px" }}>
                                No electricity balance data available. Save devices first, then click "Refresh Analysis" to generate.
                            </p>
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}
export default PropertyView;