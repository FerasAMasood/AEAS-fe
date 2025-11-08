import React, { useState, useEffect, useRef } from "react";
import { useParams, Link } from "react-router-dom";
import "./view-page.css";
import ElectricalDevicesList from "../../Components/ElectricalDevicesList";
import { getAuthHeaders } from "../../utils/auth";
import { useNotification } from "../../contexts/NotificationContext";

const PropertyView = ()=>{
    const { id } = useParams<{ id: string }>();
    const { showNotification } = useNotification();
    const [property, setProperty] = useState<{ property_name: string } | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const devicesListRef = useRef<{ save: () => Promise<void> }>(null);

    useEffect(() => {
        if (!id) return;
        
        setLoading(true);
        setError(null);
        
        fetch(`http://localhost:8000/api/properties/${id}`, {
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
        } catch (error) {
            console.error("Error saving devices:", error);
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <div className="page view-page"><p>Loading…</p></div>;
    if (error) return <div className="page view-page"><p className="text-red-600">{error}</p></div>;
    if (!property) return <div className="page view-page"><p>Property not found.</p></div>;
    
    return (
        <div className="page view-page">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
                <h2>{property.property_name}</h2>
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
        </div>
    )
}
export default PropertyView;