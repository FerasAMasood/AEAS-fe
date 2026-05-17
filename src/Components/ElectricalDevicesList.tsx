import React, { useEffect, useState, useImperativeHandle, forwardRef, useCallback, useRef } from "react";
import CategorySection from "./CategorySection";
import AddCategory from "./AddCategory";
import { useQuery } from "react-query";
import { fetchData } from "../api/api";
import { getAuthHeaders } from "../utils/auth";
import { useNotification } from "../contexts/NotificationContext";
import { getApiUrl } from "../utils/apiConfig";

type LoadingTabsState = {
  summary: boolean;
  replacements: boolean;
  delamping: boolean;
  fixes: boolean;
};

type HvacDetails = {
  totalConditionedSpaceM2: string;
  notes: string;
};

interface PropertyDevice {
  id: number;
  property_id: number;
  category_id: number;
  device_key: string;
  description: string | null;
  notes: string | null;
  factor: number;
  voltage?: number | null;
  current_amps?: number | null;
  power_factor?: number | null;
  power: number;
  quantity: number;
  operation_hours: number;
  total_consumption: number;
  category?: { id: number; lookup_value: string };
  device?: { id: number; lookup_value: string };
}

const ElectricalDevicesList = forwardRef<{ save: () => Promise<void> }, { propertyId?: string }>(({ propertyId }, ref) => {
  const { showNotification } = useNotification();
  const { data:categoriesList, isLoading, isError } = useQuery(`lookup-category`, () =>
    fetchData("lookups-search/?lookup_table=property_devices&lookup_field=device_category")
  );
  const [categories, setCategories] = useState<Array<{ key: string; label: string }>>([]);
  const [savedDevices, setSavedDevices] = useState<PropertyDevice[]>([]);
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [categoriesDetails, setCategoriesDetails] = useState<{
    [key:string]: {
        [key: string]: { [key: string]: string };
      }
  }
  >({});
  const [recommendationsModal, setRecommendationsModal] = useState<{ categoryId: string; categoryName: string } | null>(null);
  const [summaryParagraph, setSummaryParagraph] = useState<string>("");
  const [efficientReplacements, setEfficientReplacements] = useState<Array<any>>([]);
  const [unnecessaryDevices, setUnnecessaryDevices] = useState<Array<any>>([]);
  const [necessaryFixes, setNecessaryFixes] = useState<Array<any>>([]);
  const [costOfEnhancements, setCostOfEnhancements] = useState<string>("");
  const [activeTab, setActiveTab] = useState<'summary' | 'replacements' | 'delamping' | 'fixes'>('summary');
  const [loadingTabs, setLoadingTabs] = useState<LoadingTabsState>({
    summary: false,
    replacements: false,
    delamping: false,
    fixes: false,
  });
  const [replacementInvestments, setReplacementInvestments] = useState<{ [key: number]: number }>({});
  const hasFetchedRef = useRef<Set<string>>(new Set());
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set()); // Track which categories show all devices
  const [hvacDetailsModal, setHvacDetailsModal] = useState<{ categoryId: string; categoryName: string } | null>(null);
  const [hvacDetailsByCategory, setHvacDetailsByCategory] = useState<Record<string, HvacDetails>>({});
  const categoriesKeys = (!isLoading && !isError)
    ? categoriesList.filter(
        (cat: { id: string }) => categories.findIndex((c) => c.key === cat.id) === -1
      )
    : [];
  const handleAddCategory = (cat: { key: string; label: string }) => {
    setCategories([...categories, cat]);
  };

  const isCoolingRoomCategoryName = (name: string) =>
    name.toLowerCase().includes("cooling room");
  
  const saveDevices = async () => {
    if (!propertyId) {
      showNotification("Property ID is required to save devices", 'error');
      return;
    }

    // Transform the data structure to match backend expectations
    // Backend expects: { categoryId: [ { device_key, wattage, op_hours, ... } ] }
    // The backend will map wattage -> power and op_hours -> operation_hours when saving
    const transformedItems: { [key: string]: any[] } = {};
    
    Object.keys(categoriesDetails).forEach((categoryId) => {
      const devices = categoriesDetails[categoryId];
      transformedItems[categoryId] = Object.keys(devices).map((index) => {
        const device = devices[index];
        const voltage = device["voltage"] != null && device["voltage"] !== "" ? parseFloat(device["voltage"]) : null;
        const currentAmps =
          device["current_amps"] != null && device["current_amps"] !== ""
            ? parseFloat(device["current_amps"])
            : null;
        const powerFactor =
          device["power_factor"] != null && device["power_factor"] !== ""
            ? parseFloat(device["power_factor"])
            : null;
        let wattage = parseFloat(device["wattage"] || device["power"] || "0");
        if (
          voltage != null &&
          currentAmps != null &&
          powerFactor != null &&
          voltage > 0 &&
          currentAmps > 0 &&
          powerFactor > 0
        ) {
          wattage = voltage * currentAmps * powerFactor;
        }
        return {
          device_key: device['device_key'] || '',
          description: device['description'] || null,
          notes: device['notes'] || device['audtiorNotes'] || null, // Check for notes field
          factor: parseFloat(device['factor'] || '1'),
          voltage,
          current_amps: currentAmps,
          power_factor: powerFactor,
          wattage,
          quantity: parseInt(device['quantity'] || '0', 10),
          op_hours: parseFloat(device['op_hours'] || device['operation_hours'] || '0'), // Backend expects 'op_hours'
          total_consumption: parseFloat(device['total_consumption'] || '0'),
        };
      });
    });

    try {
      // The backend expects property_id and items (as JSON string)
      const payload = {
        property_id: propertyId,
        items: JSON.stringify(transformedItems)
      };

      // Try the most common Laravel route pattern for bulk operations
      // If this doesn't work, check your routes/api.php file for the exact route
      const response = await fetch(`${getApiUrl()}/property-devices/bulk`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || `Failed to save devices: ${response.status} ${response.statusText}`);
      }

      const result = await response.json();
      showNotification(result.message || "Devices saved successfully!", 'success');
    } catch (error: any) {
      console.error("Error saving devices:", error);
      showNotification(error?.message ?? "Failed to save devices", 'error');
    }
  };

  const loadSavedDevices = useCallback(async () => {
    if (!propertyId) return;
    
    setLoadingDevices(true);
    
    try {
      // NOTE: Backend API should include category_id in WHERE clause when retrieving device names
      // to prevent collisions when two devices in different categories have the same device_key
      const response = await fetch(`${getApiUrl()}/property-devices?property_id=${propertyId}`, {
        method: "GET",
        headers: getAuthHeaders(),
      });

      if (response.ok) {
        const data = await response.json();
        setSavedDevices(data);
      }
    } catch (error) {
      console.error("Error loading devices:", error);
    } finally {
      setLoadingDevices(false);
    }
  }, [propertyId]);

  const deleteDevice = async (deviceId: number) => {
    // eslint-disable-next-line no-alert
    if (!window.confirm("Are you sure you want to delete this device?")) return;
    
    try {
      const response = await fetch(`${getApiUrl()}/property-devices/${deviceId}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });

      if (response.ok) {
        showNotification("Device deleted successfully!", 'success');
        loadSavedDevices(); // Reload the list
      } else {
        const errorData = await response.json().catch(() => ({}));
        showNotification(errorData.message || "Failed to delete device", 'error');
      }
    } catch (error: any) {
      console.error("Error deleting device:", error);
      showNotification(error?.message ?? "Failed to delete device", 'error');
    }
  };

  useImperativeHandle(ref, () => ({
    save: async () => {
      await saveDevices();
      await loadSavedDevices(); // Reload after saving
    },
  }));

  useEffect(() => {
    loadSavedDevices();
  }, [loadSavedDevices]);

  useEffect(()=>{
    console.log(categoriesDetails)
    console.log(JSON.stringify(categoriesDetails))
  },[categoriesDetails])

  const isHvacCategory = useCallback((name: string) => {
    const normalized = (name || '').toLowerCase();
    return normalized.includes('hvac') || normalized.includes('havac');
  }, []);

  const getHvacDetailsStorageKey = useCallback((categoryId: string) => {
    return propertyId ? `hvac_details_${propertyId}_${categoryId}` : `hvac_details_${categoryId}`;
  }, [propertyId]);

  const loadHvacDetailsFromStorage = useCallback((categoryId: string): HvacDetails | null => {
    try {
      const raw = localStorage.getItem(getHvacDetailsStorageKey(categoryId));
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed as HvacDetails;
    } catch (e) {
      console.warn('Failed to load HVAC details from storage:', e);
      return null;
    }
  }, [getHvacDetailsStorageKey]);

  // Group saved devices by category
  const devicesByCategory: { [key: string]: PropertyDevice[] } = {};
  savedDevices.forEach(device => {
    const categoryId = device.category_id.toString();
    if (!devicesByCategory[categoryId]) {
      devicesByCategory[categoryId] = [];
    }
    devicesByCategory[categoryId].push(device);
  });
  return (
    <><div>
        {/* Saved Devices Display */}
        {loadingDevices ? (
          <p>Loading devices...</p>
        ) : savedDevices.length > 0 ? (
          <div style={{ marginBottom: "30px" }}>
            <h3 style={{ marginBottom: "15px" }}>Saved Devices</h3>
            {Object.keys(devicesByCategory).map((categoryId) => {
              const categoryName = devicesByCategory[categoryId][0]?.category?.lookup_value || `Category ${categoryId}`;
              const categoryDevices = devicesByCategory[categoryId];
              const showAll = expandedCategories.has(categoryId);
              const displayedDevices = showAll ? categoryDevices : categoryDevices.slice(0, 5);
              
              return (
                <div key={categoryId} style={{ marginBottom: "20px", border: "1px solid #ddd", padding: "15px", borderRadius: "5px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px", gap: "10px", flexWrap: "wrap" }}>
                    <h4 style={{ margin: 0 }}>{categoryName}</h4>
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      {isHvacCategory(categoryName) && (
                        <button
                          onClick={() => setHvacDetailsModal({ categoryId, categoryName })}
                          style={{
                            padding: "8px 16px",
                            backgroundColor: "#6c757d",
                            color: "white",
                            border: "none",
                            borderRadius: "4px",
                            cursor: "pointer",
                            fontSize: "14px",
                            fontWeight: "500"
                          }}
                        >
                          HVAC Details
                        </button>
                      )}
                      <button
                        onClick={() => setRecommendationsModal({ categoryId, categoryName })}
                        style={{
                          padding: "8px 16px",
                          backgroundColor: "#007bff",
                          color: "white",
                          border: "none",
                          borderRadius: "4px",
                          cursor: "pointer",
                          fontSize: "14px",
                          fontWeight: "500"
                        }}
                      >
                        Generate Recommendations
                      </button>
                    </div>
                  </div>
                  <table border={1} style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr style={{ backgroundColor: "#f5f5f5" }}>
                        <th style={{ padding: "8px", textAlign: "left" }}>Device</th>
                        <th style={{ padding: "8px", textAlign: "left" }}>Description</th>
                        {isCoolingRoomCategoryName(categoryName) && (
                          <>
                            <th style={{ padding: "8px", textAlign: "left" }}>Voltage (V)</th>
                            <th style={{ padding: "8px", textAlign: "left" }}>Current (A)</th>
                            <th style={{ padding: "8px", textAlign: "left" }}>PF</th>
                          </>
                        )}
                        <th style={{ padding: "8px", textAlign: "left" }}>Power (W)</th>
                        <th style={{ padding: "8px", textAlign: "left" }}>Quantity</th>
                        <th style={{ padding: "8px", textAlign: "left" }}>Factor</th>
                        <th style={{ padding: "8px", textAlign: "left" }}>Operation Hours</th>
                        <th style={{ padding: "8px", textAlign: "left" }}>Total Consumption</th>
                        <th style={{ padding: "8px", textAlign: "left" }}>Notes</th>
                        <th style={{ padding: "8px", textAlign: "left" }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {displayedDevices.map((device) => (
                        <tr key={device.id}>
                          <td style={{ padding: "8px" }}>{device.device?.lookup_value || device.device_key}</td>
                          <td style={{ padding: "8px" }}>{device.description || "-"}</td>
                          {isCoolingRoomCategoryName(categoryName) && (
                            <>
                              <td style={{ padding: "8px" }}>{device.voltage ?? "-"}</td>
                              <td style={{ padding: "8px" }}>{device.current_amps ?? "-"}</td>
                              <td style={{ padding: "8px" }}>{device.power_factor ?? "-"}</td>
                            </>
                          )}
                          <td style={{ padding: "8px" }}>{device.power}</td>
                          <td style={{ padding: "8px" }}>{device.quantity}</td>
                          <td style={{ padding: "8px" }}>{device.factor}</td>
                          <td style={{ padding: "8px" }}>{device.operation_hours}</td>
                          <td style={{ padding: "8px" }}>{device.total_consumption}</td>
                          <td style={{ padding: "8px" }}>{device.notes || "-"}</td>
                          <td style={{ padding: "8px" }}>
                            <button 
                              onClick={() => deleteDevice(device.id)}
                              style={{
                                padding: "5px 10px",
                                backgroundColor: "#dc3545",
                                color: "white",
                                border: "none",
                                borderRadius: "3px",
                                cursor: "pointer"
                              }}
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {categoryDevices.length > 5 && (
                    <button
                      onClick={() => {
                        const newExpanded = new Set(expandedCategories);
                        if (showAll) {
                          newExpanded.delete(categoryId);
                        } else {
                          newExpanded.add(categoryId);
                        }
                        setExpandedCategories(newExpanded);
                      }}
                      style={{
                        marginTop: "10px",
                        padding: "8px 16px",
                        backgroundColor: "#007bff",
                        color: "white",
                        border: "none",
                        borderRadius: "4px",
                        cursor: "pointer",
                        fontSize: "14px",
                      }}
                    >
                      {showAll ? "Show Less" : `Show All (${categoryDevices.length})`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ) : null}

        <hr style={{ margin: "20px 0" }} />

        {/* Add New Devices Section */}
        <h3 style={{ marginBottom: "15px" }}>Add New Devices</h3>
        <AddCategory categorySelected={handleAddCategory} categoriesKeys={categoriesKeys.map(((cat: { id: any; lookup_value: any; })=>{return {key:cat.id, label:cat.lookup_value}}))} />
      {categories.length > 0 &&
        categories.map((cat, idx) => (
          <CategorySection
            key={`${cat.key}-${idx}`}
            categoryKey={cat.key}
            categoryLabel={cat.label}
            onCategoryDetailsUpdated={(categoryDetails, categoryKey) => {
              setCategoriesDetails({ ...categoriesDetails, [categoryKey]: categoryDetails });
            }}
          />
        ))}
    </div>

    {/* Recommendations Modal */}
    {recommendationsModal && (
      <RecommendationsModal
        categoryId={recommendationsModal.categoryId}
        categoryName={recommendationsModal.categoryName}
        propertyId={propertyId}
        onClose={() => {
          setRecommendationsModal(null);
          setSummaryParagraph("");
          setEfficientReplacements([]);
          setUnnecessaryDevices([]);
          setNecessaryFixes([]);
          setActiveTab('summary');
          setReplacementInvestments({});
          hasFetchedRef.current.delete(recommendationsModal.categoryId);
        }}
        summaryParagraph={summaryParagraph}
        setSummaryParagraph={setSummaryParagraph}
        efficientReplacements={efficientReplacements}
        setEfficientReplacements={setEfficientReplacements}
        unnecessaryDevices={unnecessaryDevices}
        setUnnecessaryDevices={setUnnecessaryDevices}
        necessaryFixes={necessaryFixes}
        setNecessaryFixes={setNecessaryFixes}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        loadingTabs={loadingTabs}
        setLoadingTabs={setLoadingTabs}
        replacementInvestments={replacementInvestments}
        setReplacementInvestments={setReplacementInvestments}
      />
    )}
    {hvacDetailsModal && (
      <HvacDetailsModal
        categoryName={hvacDetailsModal.categoryName}
        initialDetails={
          hvacDetailsByCategory[hvacDetailsModal.categoryId] ||
          loadHvacDetailsFromStorage(hvacDetailsModal.categoryId) ||
          undefined
        }
        onClose={() => setHvacDetailsModal(null)}
        onSave={(details) => {
          setHvacDetailsByCategory((prev) => ({
            ...prev,
            [hvacDetailsModal.categoryId]: details,
          }));
          try {
            localStorage.setItem(
              getHvacDetailsStorageKey(hvacDetailsModal.categoryId),
              JSON.stringify(details)
            );
          } catch (e) {
            console.warn('Failed to save HVAC details to storage:', e);
          }
          setHvacDetailsModal(null);
        }}
      />
    )}
    </>
  );
});

ElectricalDevicesList.displayName = "ElectricalDevicesList";

// Recommendations Modal Component
interface RecommendationsModalProps {
  categoryId: string;
  categoryName: string;
  propertyId: string | undefined;
  onClose: () => void;
  summaryParagraph: string;
  setSummaryParagraph: (text: string) => void;
  efficientReplacements: Array<any>;
  setEfficientReplacements: (replacements: Array<any>) => void;
  unnecessaryDevices: Array<any>;
  setUnnecessaryDevices: (devices: Array<any>) => void;
  necessaryFixes: Array<any>;
  setNecessaryFixes: (fixes: Array<any>) => void;
  activeTab: 'summary' | 'replacements' | 'delamping' | 'fixes';
  setActiveTab: (tab: 'summary' | 'replacements' | 'delamping' | 'fixes') => void;
  loadingTabs: {
    summary: boolean;
    replacements: boolean;
    delamping: boolean;
    fixes: boolean;
  };
  setLoadingTabs: React.Dispatch<React.SetStateAction<LoadingTabsState>>;
  replacementInvestments: { [key: number]: number };
  setReplacementInvestments: React.Dispatch<React.SetStateAction<{ [key: number]: number }>>;
}

interface HvacDetailsModalProps {
  categoryName: string;
  initialDetails?: HvacDetails;
  onClose: () => void;
  onSave: (details: HvacDetails) => void;
}

function HvacDetailsModal({ categoryName, initialDetails, onClose, onSave }: HvacDetailsModalProps) {
  const [details, setDetails] = useState<HvacDetails>({
    totalConditionedSpaceM2: initialDetails?.totalConditionedSpaceM2 || '',
    notes: initialDetails?.notes || '',
  });

  const handleChange = (field: keyof HvacDetails) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setDetails((prev) => ({ ...prev, [field]: e.target.value }));
  };

  return (
    <div style={{
      position: "fixed",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: "rgba(0,0,0,0.5)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      zIndex: 1000
    }}>
      <div style={{
        backgroundColor: "white",
        padding: "20px",
        borderRadius: "8px",
        maxWidth: "600px",
        width: "90%",
        maxHeight: "80vh",
        overflowY: "auto"
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
          <h3 style={{ margin: 0 }}>HVAC Details - {categoryName}</h3>
          <button
            onClick={onClose}
            style={{
              padding: "4px 8px",
              backgroundColor: "#dc3545",
              color: "white",
              border: "none",
              borderRadius: "4px",
              cursor: "pointer"
            }}
          >
            X
          </button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
          <div>
            <label style={{ display: "block", marginBottom: "4px", fontSize: "13px" }}>Total Conditioned Space (m2)</label>
            <input
              type="text"
              value={details.totalConditionedSpaceM2}
              onChange={handleChange("totalConditionedSpaceM2")}
              style={{ width: "100%", padding: "8px", border: "1px solid #ccc", borderRadius: "4px" }}
              placeholder="e.g. 1200"
            />
          </div>
        </div>

        <div style={{ marginTop: "12px" }}>
          <label style={{ display: "block", marginBottom: "4px", fontSize: "13px" }}>Notes</label>
          <textarea
            value={details.notes}
            onChange={handleChange("notes")}
            style={{ width: "100%", minHeight: "80px", padding: "8px", border: "1px solid #ccc", borderRadius: "4px" }}
            placeholder="Any additional HVAC details..."
          />
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px" }}>
          <button
            onClick={onClose}
            style={{
              padding: "8px 16px",
              backgroundColor: "#6c757d",
              color: "white",
              border: "none",
              borderRadius: "4px",
              cursor: "pointer"
            }}
          >
            Cancel
          </button>
          <button
            onClick={() => onSave(details)}
            style={{
              padding: "8px 16px",
              backgroundColor: "#28a745",
              color: "white",
              border: "none",
              borderRadius: "4px",
              cursor: "pointer"
            }}
          >
            Save Details
          </button>
        </div>
      </div>
    </div>
  );
}

function RecommendationsModal({
  categoryId,
  categoryName,
  propertyId,
  onClose,
  summaryParagraph,
  setSummaryParagraph,
  efficientReplacements,
  setEfficientReplacements,
  unnecessaryDevices,
  setUnnecessaryDevices,
  necessaryFixes,
  setNecessaryFixes,
  activeTab,
  setActiveTab,
  loadingTabs,
  setLoadingTabs,
  replacementInvestments,
  setReplacementInvestments,
}: RecommendationsModalProps) {
  const [costOfEnhancements, setCostOfEnhancements] = useState<string>("");
  
  // Calculate financial metrics
  const calculateFinancialMetrics = (replacement: any, investment: number) => {
    if (!investment || investment <= 0) {
      return { spbp: null, pw: null, ror: null };
    }
    const annualSavings = replacement.savings_nis;
    const spbp = investment / annualSavings;
    const ror = (annualSavings / investment) * 100;
    const discountRate = 0.05;
    const projectLifetime = 10;
    const presentWorthFactor = (1 - Math.pow(1 + discountRate, -projectLifetime)) / discountRate;
    const pw = (annualSavings * presentWorthFactor) - investment;
    return { spbp, pw, ror };
  };

  // Function to load saved recommendations
  const loadSavedRecommendations = async () => {
    if (!propertyId) return false;
    try {
      const response = await fetch(`${getApiUrl()}/properties/${propertyId}/categories/${categoryId}/recommendations/saved`, {
        method: "GET",
        headers: getAuthHeaders(),
      });
      if (response.ok) {
        const data = await response.json();
        if (data.recommendations_data) {
          setSummaryParagraph(data.recommendations_data.summary_paragraph || "");
          setEfficientReplacements(data.recommendations_data.efficient_replacements || []);
          setUnnecessaryDevices(data.recommendations_data.unnecessary_devices || []);
          setNecessaryFixes(data.recommendations_data.necessary_fixes || []);
          setCostOfEnhancements(data.recommendations_data.cost_of_enhancements || "");
          if (data.recommendations_data.replacement_investments) {
            setReplacementInvestments(data.recommendations_data.replacement_investments);
          }
          // Reset unsaved changes when loading saved data
          setUnsavedChanges({
            summary: false,
            replacements: false,
            delamping: false,
            fixes: false,
          });
          return true;
        }
      }
    } catch (error: any) {
      console.error("Error loading saved recommendations:", error);
    }
    return false;
  };

  // Function to fetch summary
  const fetchSummary = async () => {
    if (!propertyId) {
      alert("Property ID is required");
      return;
    }
    setLoadingTabs((prev: LoadingTabsState) => ({ ...prev, summary: true }));
    try {
      const response = await fetch(`${getApiUrl()}/properties/${propertyId}/categories/${categoryId}/recommendations/summary`, {
        method: "GET",
        headers: getAuthHeaders(),
      });
      if (response.ok) {
        const data = await response.json();
        setSummaryParagraph(data.summary_paragraph || "");
        // Mark as unsaved so user can explicitly save retrieved/generate results
        setUnsavedChanges((prev) => ({ ...prev, summary: true }));
      } else {
        const errorData = await response.json().catch(() => ({}));
        alert(errorData.message || "Failed to fetch summary");
      }
    } catch (error: any) {
      console.error("Error fetching summary:", error);
      alert(error?.message ?? "Failed to fetch summary");
    } finally {
      setLoadingTabs((prev: LoadingTabsState) => ({ ...prev, summary: false }));
    }
  };

  // Function to fetch replacements
  const fetchReplacements = async () => {
    if (!propertyId) {
      alert("Property ID is required");
      return;
    }
    setLoadingTabs((prev: LoadingTabsState) => ({ ...prev, replacements: true }));
    try {
      const response = await fetch(`${getApiUrl()}/properties/${propertyId}/categories/${categoryId}/recommendations/replacements`, {
        method: "GET",
        headers: getAuthHeaders(),
      });
      if (response.ok) {
        const data = await response.json();
        setEfficientReplacements(data.efficient_replacements || []);
        setUnsavedChanges((prev) => ({ ...prev, replacements: true }));
      } else {
        const errorData = await response.json().catch(() => ({}));
        alert(errorData.message || "Failed to fetch replacements");
      }
    } catch (error: any) {
      console.error("Error fetching replacements:", error);
      alert(error?.message ?? "Failed to fetch replacements");
    } finally {
      setLoadingTabs((prev: LoadingTabsState) => ({ ...prev, replacements: false }));
    }
  };

  // Function to fetch delamping
  const fetchDelamping = async () => {
    if (!propertyId) {
      alert("Property ID is required");
      return;
    }
    setLoadingTabs((prev: LoadingTabsState) => ({ ...prev, delamping: true }));
    try {
      const response = await fetch(`${getApiUrl()}/properties/${propertyId}/categories/${categoryId}/recommendations/delamping`, {
        method: "GET",
        headers: getAuthHeaders(),
      });
      if (response.ok) {
        const data = await response.json();
        setUnnecessaryDevices(data.unnecessary_devices || []);
        setUnsavedChanges((prev) => ({ ...prev, delamping: true }));
      } else {
        const errorData = await response.json().catch(() => ({}));
        alert(errorData.message || "Failed to fetch delamping data");
      }
    } catch (error: any) {
      console.error("Error fetching delamping:", error);
      alert(error?.message ?? "Failed to fetch delamping data");
    } finally {
      setLoadingTabs((prev: LoadingTabsState) => ({ ...prev, delamping: false }));
    }
  };

  // Function to fetch fixes
  const fetchFixes = async () => {
    if (!propertyId) {
      alert("Property ID is required");
      return;
    }
    setLoadingTabs((prev: LoadingTabsState) => ({ ...prev, fixes: true }));
    try {
      const response = await fetch(`${getApiUrl()}/properties/${propertyId}/categories/${categoryId}/recommendations/fixes`, {
        method: "GET",
        headers: getAuthHeaders(),
      });
      if (response.ok) {
        const data = await response.json();
        setNecessaryFixes(data.necessary_fixes || []);
        setUnsavedChanges((prev) => ({ ...prev, fixes: true }));
      } else {
        const errorData = await response.json().catch(() => ({}));
        alert(errorData.message || "Failed to fetch fixes");
      }
    } catch (error: any) {
      console.error("Error fetching fixes:", error);
      alert(error?.message ?? "Failed to fetch fixes");
    } finally {
      setLoadingTabs((prev: LoadingTabsState) => ({ ...prev, fixes: false }));
    }
  };

  // Function to save a specific tab's recommendations
  const saveTabRecommendations = async (tab: 'summary' | 'replacements' | 'delamping' | 'fixes') => {
    if (!propertyId) {
      alert("Property ID is required");
      return;
    }

    // First, load existing saved data
    let existingData: any = {};
    try {
      const savedResponse = await fetch(`${getApiUrl()}/properties/${propertyId}/categories/${categoryId}/recommendations/saved`, {
        method: "GET",
        headers: getAuthHeaders(),
      });
      if (savedResponse.ok) {
        const savedData = await savedResponse.json();
        if (savedData.recommendations_data) {
          existingData = savedData.recommendations_data;
        }
      }
    } catch (error) {
      console.error("Error loading existing data:", error);
    }

    // Prepare data to save - merge with existing data
    const dataToSave: any = {
      ...existingData,
      replacement_investments: { ...(existingData.replacement_investments || {}), ...replacementInvestments },
    };
    dataToSave.cost_of_enhancements = costOfEnhancements;

    // Update only the current tab's data
    if (tab === 'summary') {
      dataToSave.summary_paragraph = summaryParagraph;
    } else if (tab === 'replacements') {
      dataToSave.efficient_replacements = efficientReplacements;
    } else if (tab === 'delamping') {
      dataToSave.unnecessary_devices = unnecessaryDevices;
    } else if (tab === 'fixes') {
      dataToSave.necessary_fixes = necessaryFixes;
    }

    try {
      const response = await fetch(`${getApiUrl()}/properties/${propertyId}/categories/${categoryId}/recommendations/save`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          recommendations_data: dataToSave,
        }),
      });
      if (response.ok) {
        alert(`${tab.charAt(0).toUpperCase() + tab.slice(1)} saved successfully!`);
        setUnsavedChanges((prev) => ({ ...prev, [tab]: false }));
      } else {
        const errorData = await response.json().catch(() => ({}));
        alert(errorData.message || "Failed to save recommendations");
      }
    } catch (error: any) {
      console.error("Error saving recommendations:", error);
      alert(error?.message ?? "Failed to save recommendations");
    }
  };

  // State to track unsaved changes per tab
  const [unsavedChanges, setUnsavedChanges] = useState<{
    summary: boolean;
    replacements: boolean;
    delamping: boolean;
    fixes: boolean;
  }>({
    summary: false,
    replacements: false,
    delamping: false,
    fixes: false,
  });

  // Function to discard changes for a specific tab
  const discardTabChanges = (tab: 'summary' | 'replacements' | 'delamping' | 'fixes') => {
    // Reload saved data for this tab
    loadSavedRecommendations();
    setUnsavedChanges((prev) => ({ ...prev, [tab]: false }));
  };

  // Load saved recommendations when modal opens
  useEffect(() => {
    if (propertyId) {
      loadSavedRecommendations();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryId, propertyId]);

  // State for showing all items in each tab
  const [showAllReplacements, setShowAllReplacements] = useState(false);
  const [showAllDelamping, setShowAllDelamping] = useState(false);
  const [showAllFixes, setShowAllFixes] = useState(false);

  const hasData = summaryParagraph || efficientReplacements.length > 0 || unnecessaryDevices.length > 0 || necessaryFixes.length > 0;

  return (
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
      onClick={onClose}
    >
      <div
        style={{
          backgroundColor: "white",
          borderRadius: "8px",
          padding: "30px",
          maxWidth: "900px",
          width: "90%",
          maxHeight: "90vh",
          overflowY: "auto",
          position: "relative",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", borderBottom: "1px solid #ddd", paddingBottom: "15px" }}>
          <div>
            <h3 style={{ margin: 0 }}>Recommendations for {categoryName}</h3>
            {hasData && (
              <p style={{ margin: "5px 0 0 0", fontSize: "12px", color: "#28a745", fontStyle: "italic" }}>
                Data loaded
              </p>
            )}
          </div>
          <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
            <button
              onClick={() => saveTabRecommendations(activeTab)}
              disabled={!unsavedChanges[activeTab]}
              style={{
                padding: "8px 16px",
                backgroundColor: unsavedChanges[activeTab] ? "#28a745" : "#9ca3af",
                color: "white",
                border: "none",
                borderRadius: "4px",
                cursor: unsavedChanges[activeTab] ? "pointer" : "not-allowed",
                fontSize: "14px",
                fontWeight: "500"
              }}
            >
              Save {activeTab.charAt(0).toUpperCase() + activeTab.slice(1)}
            </button>
            <button
              onClick={() => discardTabChanges(activeTab)}
              disabled={!unsavedChanges[activeTab]}
              style={{
                padding: "8px 16px",
                backgroundColor: unsavedChanges[activeTab] ? "#dc3545" : "#9ca3af",
                color: "white",
                border: "none",
                borderRadius: "4px",
                cursor: unsavedChanges[activeTab] ? "pointer" : "not-allowed",
                fontSize: "14px",
                fontWeight: "500"
              }}
            >
              Discard
            </button>
            <button
              onClick={onClose}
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
        </div>

        <div style={{ marginBottom: "20px" }}>
          <label style={{ display: "block", marginBottom: "6px", fontWeight: "bold", fontSize: "14px" }}>
            Cost of Enhancements
          </label>
          <input
            type="text"
            value={costOfEnhancements}
            onChange={(e) => {
              setCostOfEnhancements(e.target.value);
              setUnsavedChanges((prev) => {
                if (!prev[activeTab]) {
                  return { ...prev, [activeTab]: true };
                }
                return prev;
              });
            }}
            style={{ width: "260px", padding: "8px", border: "1px solid #ddd", borderRadius: "4px", fontSize: "14px" }}
            placeholder="Enter cost"
          />
        </div>

        {/* Tabs */}
        <div style={{ display: "flex", gap: "10px", marginBottom: "20px", borderBottom: "2px solid #ddd" }}>
          <button
            onClick={() => setActiveTab('summary')}
            style={{
              padding: "10px 20px",
              backgroundColor: activeTab === 'summary' ? "#007bff" : "transparent",
              color: activeTab === 'summary' ? "white" : "#666",
              border: "none",
              borderBottom: activeTab === 'summary' ? "2px solid #007bff" : "2px solid transparent",
              cursor: "pointer",
              fontSize: "14px",
              fontWeight: activeTab === 'summary' ? "bold" : "normal",
            }}
          >
            Summary
          </button>
          <button
            onClick={() => setActiveTab('replacements')}
            style={{
              padding: "10px 20px",
              backgroundColor: activeTab === 'replacements' ? "#007bff" : "transparent",
              color: activeTab === 'replacements' ? "white" : "#666",
              border: "none",
              borderBottom: activeTab === 'replacements' ? "2px solid #007bff" : "2px solid transparent",
              cursor: "pointer",
              fontSize: "14px",
              fontWeight: activeTab === 'replacements' ? "bold" : "normal",
            }}
          >
            Replacements
          </button>
          {(categoryName.toLowerCase() === 'lighting' || categoryName.toLowerCase() === 'إضاءة') && (
            <button
              onClick={() => setActiveTab('delamping')}
              style={{
                padding: "10px 20px",
                backgroundColor: activeTab === 'delamping' ? "#007bff" : "transparent",
                color: activeTab === 'delamping' ? "white" : "#666",
                border: "none",
                borderBottom: activeTab === 'delamping' ? "2px solid #007bff" : "2px solid transparent",
                cursor: "pointer",
                fontSize: "14px",
                fontWeight: activeTab === 'delamping' ? "bold" : "normal",
              }}
            >
              Lighting
            </button>
          )}
          <button
            onClick={() => setActiveTab('fixes')}
            style={{
              padding: "10px 20px",
              backgroundColor: activeTab === 'fixes' ? "#007bff" : "transparent",
              color: activeTab === 'fixes' ? "white" : "#666",
              border: "none",
              borderBottom: activeTab === 'fixes' ? "2px solid #007bff" : "2px solid transparent",
              cursor: "pointer",
              fontSize: "14px",
              fontWeight: activeTab === 'fixes' ? "bold" : "normal",
            }}
          >
            Fixes
          </button>
        </div>

        {/* Tab Content - Simplified for now, full implementation needed */}
        <div style={{ minHeight: "200px" }}>
          {loadingTabs[activeTab] ? (
            <div style={{ textAlign: "center", padding: "40px" }}>
              <span style={{ 
                display: "inline-block",
                width: "24px",
                height: "24px",
                border: "3px solid #007bff",
                borderTop: "3px solid transparent",
                borderRadius: "50%",
                animation: "spin 0.8s linear infinite"
              }}></span>
              <p style={{ marginTop: "15px", color: "#666" }}>Loading...</p>
            </div>
          ) : (
            <div>
              {activeTab === 'summary' && (
                <div>
                  {!summaryParagraph ? (
                    <div style={{ textAlign: "center", padding: "40px" }}>
                      <p style={{ marginBottom: "20px", color: "#666" }}>No summary available. Click the button below to generate.</p>
                      <button onClick={fetchSummary} disabled={loadingTabs.summary} style={{ padding: "12px 24px", backgroundColor: "#007bff", color: "white", border: "none", borderRadius: "4px", cursor: "pointer" }}>
                        Generate Summary
                      </button>
                    </div>
                  ) : (
                    <div>
                      <label style={{ display: "block", marginBottom: "8px", fontWeight: "bold", fontSize: "14px" }}>Summary Paragraph:</label>
                      <textarea
                        value={summaryParagraph}
                        onChange={(e) => {
                          setSummaryParagraph(e.target.value);
                          setUnsavedChanges((prev) => {
                            if (!prev.summary) {
                              return { ...prev, summary: true };
                            }
                            return prev;
                          });
                        }}
                        style={{ width: "100%", minHeight: "200px", padding: "12px", border: "1px solid #ddd", borderRadius: "4px", fontSize: "14px", fontFamily: "inherit", resize: "vertical" }}
                        placeholder="Summary paragraph will appear here..."
                      />
                      <button onClick={fetchSummary} disabled={loadingTabs.summary} style={{ marginTop: "10px", padding: "8px 16px", backgroundColor: "#6c757d", color: "white", border: "none", borderRadius: "4px", cursor: "pointer", fontSize: "14px" }}>
                        Regenerate
                      </button>
                    </div>
                  )}
                </div>
              )}
              {activeTab === 'replacements' && (
                <div>
                  {efficientReplacements.length === 0 ? (
                    <div style={{ textAlign: "center", padding: "40px" }}>
                      <p style={{ marginBottom: "20px", color: "#666" }}>No replacement data available. Click the button below to generate.</p>
                      <button onClick={fetchReplacements} disabled={loadingTabs.replacements} style={{ padding: "12px 24px", backgroundColor: "#007bff", color: "white", border: "none", borderRadius: "4px", cursor: "pointer" }}>
                        Generate Replacements
                      </button>
                    </div>
                  ) : (
                    <div>
                      {(showAllReplacements ? efficientReplacements : efficientReplacements.slice(0, 5)).map((replacement, idx) => {
                        const investment = replacementInvestments[idx] || 0;
                        const metrics = calculateFinancialMetrics(replacement, investment);
                        
                        return (
                          <div key={idx} style={{ marginBottom: "30px", padding: "15px", backgroundColor: "#f9f9f9", borderRadius: "4px" }}>
                            <label style={{ display: "block", marginBottom: "8px", fontWeight: "bold", fontSize: "14px" }}>Summary:</label>
                            <textarea
                              value={replacement.summary || ''}
                              onChange={(e) => {
                                const updated = [...efficientReplacements];
                                updated[idx] = { ...updated[idx], summary: e.target.value };
                                setEfficientReplacements(updated);
                                setUnsavedChanges((prev) => {
                                  if (!prev.replacements) {
                                    return { ...prev, replacements: true };
                                  }
                                  return prev;
                                });
                              }}
                              style={{ width: "100%", minHeight: "100px", padding: "12px", border: "1px solid #ddd", borderRadius: "4px", fontSize: "14px", fontFamily: "inherit", resize: "vertical", lineHeight: "1.6" }}
                              placeholder="Summary paragraph..."
                            />
                            
                            <div style={{ marginBottom: "15px", marginTop: "15px" }}>
                              <label style={{ display: "block", marginBottom: "5px", fontWeight: "bold", fontSize: "14px" }}>
                                Total Investment (NIS):
                              </label>
                              <input
                                type="number"
                                value={investment || ''}
                                onChange={(e) => {
                                  const value = parseFloat(e.target.value) || 0;
                                  setReplacementInvestments((prev: { [key: number]: number }) => ({
                                    ...prev,
                                    [idx]: value,
                                  }));
                                  setUnsavedChanges((prev) => {
                                    if (!prev.replacements) {
                                      return { ...prev, replacements: true };
                                    }
                                    return prev;
                                  });
                                }}
                                style={{
                                  width: "200px",
                                  padding: "8px",
                                  border: "1px solid #ddd",
                                  borderRadius: "4px",
                                  fontSize: "14px"
                                }}
                                placeholder="Enter investment amount"
                                min="0"
                                step="0.01"
                              />
                            </div>
                            
                            <div style={{ marginTop: "15px" }}>
                              <p style={{ marginBottom: "10px", fontWeight: "bold" }}>Table {idx + 1} shows {replacement.old_type.toLowerCase()} replacement energy savings by replacing {replacement.old_type.toLowerCase()} lights with {replacement.new_type}:</p>
                              
                              <table border={1} style={{ width: "100%", borderCollapse: "collapse", marginTop: "10px" }}>
                                <thead>
                                  <tr style={{ backgroundColor: "#f5f5f5" }}>
                                    <th style={{ padding: "10px", textAlign: "left" }}>Value</th>
                                    <th style={{ padding: "10px", textAlign: "left" }}>Unit</th>
                                    <th style={{ padding: "10px", textAlign: "left" }}>{replacement.old_type}</th>
                                    <th style={{ padding: "10px", textAlign: "left" }}>{replacement.new_type}</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  <tr>
                                    <td style={{ padding: "8px" }} rowSpan={2}>Consumption</td>
                                    <td style={{ padding: "8px" }}>kWh/year</td>
                                    <td style={{ padding: "8px" }}>{replacement.old_consumption_kwh.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                                    <td style={{ padding: "8px" }}>{replacement.new_consumption_kwh.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                                  </tr>
                                  <tr>
                                    <td style={{ padding: "8px" }}>NIS/year</td>
                                    <td style={{ padding: "8px" }}>{replacement.old_cost_nis.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                    <td style={{ padding: "8px" }}>{replacement.new_cost_nis.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                  </tr>
                                  <tr>
                                    <td style={{ padding: "8px" }} rowSpan={2}>Saving</td>
                                    <td style={{ padding: "8px" }}>kWh/year</td>
                                    <td style={{ padding: "8px" }}>{replacement.savings_kwh.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                                    <td style={{ padding: "8px" }}></td>
                                  </tr>
                                  <tr>
                                    <td style={{ padding: "8px" }}>NIS/year</td>
                                    <td style={{ padding: "8px" }}>{replacement.savings_nis.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                    <td style={{ padding: "8px" }}></td>
                                  </tr>
                                  {investment > 0 && (
                                    <>
                                      <tr>
                                        <td style={{ padding: "8px" }}>Investment</td>
                                        <td style={{ padding: "8px" }}>NIS</td>
                                        <td style={{ padding: "8px" }}>{investment.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                        <td style={{ padding: "8px" }}></td>
                                      </tr>
                                      <tr>
                                        <td style={{ padding: "8px" }}>SPBP</td>
                                        <td style={{ padding: "8px" }}>Year</td>
                                        <td style={{ padding: "8px" }}>{metrics.spbp ? metrics.spbp.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '-'}</td>
                                        <td style={{ padding: "8px" }}></td>
                                      </tr>
                                      <tr>
                                        <td style={{ padding: "8px" }}>PW</td>
                                        <td style={{ padding: "8px" }}>NIS</td>
                                        <td style={{ padding: "8px" }}>{metrics.pw ? metrics.pw.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-'}</td>
                                        <td style={{ padding: "8px" }}></td>
                                      </tr>
                                      <tr>
                                        <td style={{ padding: "8px" }}>RoR</td>
                                        <td style={{ padding: "8px" }}>%</td>
                                        <td style={{ padding: "8px" }}>{metrics.ror ? metrics.ror.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '-'}</td>
                                        <td style={{ padding: "8px" }}></td>
                                      </tr>
                                    </>
                                  )}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        );
                      })}
                      {efficientReplacements.length > 5 && (
                        <button
                          onClick={() => setShowAllReplacements(!showAllReplacements)}
                          style={{
                            marginTop: "10px",
                            marginRight: "10px",
                            padding: "8px 16px",
                            backgroundColor: "#007bff",
                            color: "white",
                            border: "none",
                            borderRadius: "4px",
                            cursor: "pointer",
                            fontSize: "14px",
                          }}
                        >
                          {showAllReplacements ? "Show Less" : `Show All (${efficientReplacements.length})`}
                        </button>
                      )}
                      <button
                        onClick={fetchReplacements}
                        disabled={loadingTabs.replacements}
                        style={{
                          marginTop: "10px",
                          padding: "8px 16px",
                          backgroundColor: "#6c757d",
                          color: "white",
                          border: "none",
                          borderRadius: "4px",
                          cursor: loadingTabs.replacements ? "not-allowed" : "pointer",
                          fontSize: "14px",
                        }}
                      >
                        Regenerate
                      </button>
                    </div>
                  )}
                </div>
              )}
              {activeTab === 'delamping' && (
                <div>
                  {unnecessaryDevices.length === 0 ? (
                    <div style={{ textAlign: "center", padding: "40px" }}>
                      <p style={{ marginBottom: "20px", color: "#666" }}>No delamping data available. Click the button below to generate.</p>
                      <button onClick={fetchDelamping} disabled={loadingTabs.delamping} style={{ padding: "12px 24px", backgroundColor: "#007bff", color: "white", border: "none", borderRadius: "4px", cursor: "pointer" }}>
                        Generate Delamping
                      </button>
                    </div>
                  ) : (
                    <div>
                      {(showAllDelamping ? unnecessaryDevices : unnecessaryDevices.slice(0, 5)).map((item: any, itemIdx: number) => (
                        <div key={itemIdx} style={{ marginBottom: "30px", padding: "15px", backgroundColor: "#f9f9f9", borderRadius: "4px" }}>
                          <label style={{ display: "block", marginBottom: "8px", fontWeight: "bold", fontSize: "14px" }}>Summary:</label>
                          <textarea
                            value={item.summary || ''}
                            onChange={(e) => {
                              const updated = [...unnecessaryDevices];
                              updated[itemIdx] = { ...updated[itemIdx], summary: e.target.value };
                              setUnnecessaryDevices(updated);
                              setUnsavedChanges((prev) => {
                                if (!prev.delamping) {
                                  return { ...prev, delamping: true };
                                }
                                return prev;
                              });
                            }}
                            style={{ width: "100%", minHeight: "100px", padding: "12px", border: "1px solid #ddd", borderRadius: "4px", fontSize: "14px", fontFamily: "inherit", resize: "vertical", lineHeight: "1.6" }}
                            placeholder="Summary paragraph..."
                          />
                          
                          {item.delamping_data && item.delamping_data.length > 0 && (
                            <div style={{ marginTop: "15px" }}>
                              <p style={{ marginBottom: "10px", fontWeight: "bold" }}>Table {itemIdx + 1}: List of rooms to be delamped with delamping percentage</p>
                              
                              {(() => {
                                const allRooms = item.delamping_data;
                                const totalConsumption = allRooms.reduce((sum: number, r: any) => sum + r.consumption_kwh_year, 0);
                                const totalSaving = allRooms.reduce((sum: number, r: any) => sum + r.delamping_saving_kwh, 0);
                                
                                return (
                                  <table border={1} style={{ width: "100%", borderCollapse: "collapse", marginTop: "10px", fontSize: "12px" }}>
                                    <thead>
                                      <tr style={{ backgroundColor: "#f5f5f5" }}>
                                        <th style={{ padding: "8px", textAlign: "left" }} colSpan={9}>Building 1</th>
                                        <th style={{ padding: "8px", textAlign: "center" }} colSpan={2}>Saving</th>
                                      </tr>
                                      <tr style={{ backgroundColor: "#f5f5f5" }}>
                                        <th style={{ padding: "8px", textAlign: "left" }}>Room Name</th>
                                        <th style={{ padding: "8px", textAlign: "center" }}>Lux</th>
                                        <th style={{ padding: "8px", textAlign: "center" }}>Target Lux</th>
                                        <th style={{ padding: "8px", textAlign: "center" }}>LED</th>
                                        <th style={{ padding: "8px", textAlign: "center" }}>Fluorescent</th>
                                        <th style={{ padding: "8px", textAlign: "center" }}>LED Watt</th>
                                        <th style={{ padding: "8px", textAlign: "center" }}>Fluorescent Watt</th>
                                        <th style={{ padding: "8px", textAlign: "center" }}>Operation Time (h/year)</th>
                                        <th style={{ padding: "8px", textAlign: "center" }}>Consumption (KWh/Year)</th>
                                        <th style={{ padding: "8px", textAlign: "center" }}>Delamping Fix%</th>
                                        <th style={{ padding: "8px", textAlign: "center" }}>Delamping Saving</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {allRooms.map((room: any, roomIdx: number) => (
                                        <tr key={roomIdx}>
                                          <td style={{ padding: "6px" }}>{room.room_name}</td>
                                          <td style={{ padding: "6px", textAlign: "center" }}>{room.lux !== null ? room.lux : '-'}</td>
                                          <td style={{ padding: "6px", textAlign: "center" }}>{room.target_lux !== null ? room.target_lux : '-'}</td>
                                          <td style={{ padding: "6px", textAlign: "center" }}>{room.led_count}</td>
                                          <td style={{ padding: "6px", textAlign: "center" }}>{room.fluorescent_count}</td>
                                          <td style={{ padding: "6px", textAlign: "center" }}>{room.led_watt}</td>
                                          <td style={{ padding: "6px", textAlign: "center" }}>{room.fluorescent_watt}</td>
                                          <td style={{ padding: "6px", textAlign: "center" }}>{room.operation_time}</td>
                                          <td style={{ padding: "6px", textAlign: "center" }}>{room.consumption_kwh_year.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                          <td style={{ padding: "6px", textAlign: "center" }}>{room.delamping_fix_percent}%</td>
                                          <td style={{ padding: "6px", textAlign: "center" }}>{room.delamping_saving_kwh.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                        </tr>
                                      ))}
                                      <tr style={{ backgroundColor: "#e9e9e9", fontWeight: "bold" }}>
                                        <td style={{ padding: "6px" }} colSpan={8}>Total</td>
                                        <td style={{ padding: "6px", textAlign: "center" }}>
                                          {totalConsumption.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </td>
                                        <td style={{ padding: "6px" }}></td>
                                        <td style={{ padding: "6px", textAlign: "center" }}>
                                          {totalSaving.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </td>
                                      </tr>
                                    </tbody>
                                  </table>
                                );
                              })()}
                            </div>
                          )}
                        </div>
                      ))}
                      {unnecessaryDevices.length > 5 && (
                        <button
                          onClick={() => setShowAllDelamping(!showAllDelamping)}
                          style={{
                            marginTop: "10px",
                            marginRight: "10px",
                            padding: "8px 16px",
                            backgroundColor: "#007bff",
                            color: "white",
                            border: "none",
                            borderRadius: "4px",
                            cursor: "pointer",
                            fontSize: "14px",
                          }}
                        >
                          {showAllDelamping ? "Show Less" : `Show All (${unnecessaryDevices.length})`}
                        </button>
                      )}
                      <button
                        onClick={fetchDelamping}
                        disabled={loadingTabs.delamping}
                        style={{
                          marginTop: "10px",
                          padding: "8px 16px",
                          backgroundColor: "#6c757d",
                          color: "white",
                          border: "none",
                          borderRadius: "4px",
                          cursor: loadingTabs.delamping ? "not-allowed" : "pointer",
                          fontSize: "14px",
                        }}
                      >
                        Regenerate
                      </button>
                    </div>
                  )}
                </div>
              )}
              {activeTab === 'fixes' && (
                <div>
                  {necessaryFixes.length === 0 ? (
                    <div style={{ textAlign: "center", padding: "40px" }}>
                      <p style={{ marginBottom: "20px", color: "#666" }}>No fixes data available. Click the button below to generate.</p>
                      <button onClick={fetchFixes} disabled={loadingTabs.fixes} style={{ padding: "12px 24px", backgroundColor: "#007bff", color: "white", border: "none", borderRadius: "4px", cursor: "pointer" }}>
                        Generate Fixes
                      </button>
                    </div>
                  ) : (
                    <div>
                      {(showAllFixes ? necessaryFixes : necessaryFixes.slice(0, 5)).map((fixGroup: any, groupIdx: number) => (
                        <div key={groupIdx} style={{ marginBottom: "30px", padding: "15px", backgroundColor: "#f9f9f9", borderRadius: "4px" }}>
                          <label style={{ display: "block", marginBottom: "8px", fontWeight: "bold", fontSize: "14px" }}>Summary:</label>
                          <textarea
                            value={fixGroup.summary || ''}
                            onChange={(e) => {
                              const updated = [...necessaryFixes];
                              updated[groupIdx] = { ...updated[groupIdx], summary: e.target.value };
                              setNecessaryFixes(updated);
                              setUnsavedChanges((prev) => {
                                if (!prev.fixes) {
                                  return { ...prev, fixes: true };
                                }
                                return prev;
                              });
                            }}
                            style={{ width: "100%", minHeight: "100px", padding: "12px", border: "1px solid #ddd", borderRadius: "4px", fontSize: "14px", fontFamily: "inherit", resize: "vertical", lineHeight: "1.6" }}
                            placeholder="Summary paragraph..."
                          />
                          
                          {fixGroup.fixes_data && fixGroup.fixes_data.length > 0 && (
                            <div style={{ marginTop: "15px" }}>
                              <p style={{ marginBottom: "10px", fontWeight: "bold" }}>Table {groupIdx + 1}: Necessary fixes grouped by description</p>
                              
                              <table border={1} style={{ width: "100%", borderCollapse: "collapse", marginTop: "10px", fontSize: "12px" }}>
                                <thead>
                                  <tr style={{ backgroundColor: "#f5f5f5" }}>
                                    <th style={{ padding: "8px", textAlign: "left" }}>Description</th>
                                    <th style={{ padding: "8px", textAlign: "left" }}>Device Name</th>
                                    <th style={{ padding: "8px", textAlign: "center" }}>Issue</th>
                                    <th style={{ padding: "8px", textAlign: "center" }}>Quantity</th>
                                    <th style={{ padding: "8px", textAlign: "center" }}>Power (W)</th>
                                    <th style={{ padding: "8px", textAlign: "left" }}>Notes</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {fixGroup.fixes_data.map((fix: any, fixIdx: number) => (
                                    <tr key={fixIdx}>
                                      <td style={{ padding: "8px" }}>{fix.description || '-'}</td>
                                      <td style={{ padding: "8px" }}>{fix.device_name}</td>
                                      <td style={{ padding: "8px", textAlign: "center" }}>{fix.issue}</td>
                                      <td style={{ padding: "8px", textAlign: "center" }}>{fix.quantity}</td>
                                      <td style={{ padding: "8px", textAlign: "center" }}>{fix.power}</td>
                                      <td style={{ padding: "8px" }}>{fix.notes || '-'}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      ))}
                      {necessaryFixes.length > 5 && (
                        <button
                          onClick={() => setShowAllFixes(!showAllFixes)}
                          style={{
                            marginTop: "10px",
                            marginRight: "10px",
                            padding: "8px 16px",
                            backgroundColor: "#007bff",
                            color: "white",
                            border: "none",
                            borderRadius: "4px",
                            cursor: "pointer",
                            fontSize: "14px",
                          }}
                        >
                          {showAllFixes ? "Show Less" : `Show All (${necessaryFixes.length})`}
                        </button>
                      )}
                      <button
                        onClick={fetchFixes}
                        disabled={loadingTabs.fixes}
                        style={{
                          marginTop: "10px",
                          padding: "8px 16px",
                          backgroundColor: "#6c757d",
                          color: "white",
                          border: "none",
                          borderRadius: "4px",
                          cursor: loadingTabs.fixes ? "not-allowed" : "pointer",
                          fontSize: "14px",
                        }}
                      >
                        Regenerate
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default ElectricalDevicesList;
