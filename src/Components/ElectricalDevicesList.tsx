import { useEffect, useState, useImperativeHandle, forwardRef, useCallback } from "react";
import CategorySection from "./CategorySection";
import AddCategory from "./AddCategory";
import { useQuery } from "react-query";
import { fetchData } from "../api/api";
import { getAuthHeaders } from "../utils/auth";
import { useNotification } from "../contexts/NotificationContext";

interface PropertyDevice {
  id: number;
  property_id: number;
  category_id: number;
  device_key: string;
  description: string | null;
  notes: string | null;
  factor: number;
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
  const [categories, setCategories] = useState<Array<string>>([]);
  const [savedDevices, setSavedDevices] = useState<PropertyDevice[]>([]);
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [categoriesDetails, setCategoriesDetails] = useState<{
    [key:string]: {
        [key: string]: { [key: string]: string };
      }
  }
  >({});
  const categoriesKeys = (!isLoading && !isError) ? categoriesList.filter(((cat: { id: string; })=>categories.indexOf(cat.id) === -1)) : [];
  const handleAddCategory = (cat: any)=>{
    setCategories([...categories, cat])
  }
  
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
        return {
          device_key: device['device_key'] || '',
          description: device['description'] || null,
          notes: device['notes'] || device['audtiorNotes'] || null, // Check for notes field
          factor: parseFloat(device['factor'] || '1'),
          wattage: parseFloat(device['wattage'] || device['power'] || '0'), // Backend expects 'wattage'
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
      const response = await fetch(`http://localhost:8000/api/property-devices/bulk`, {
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
      const response = await fetch(`http://localhost:8000/api/property-devices?property_id=${propertyId}`, {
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
      const response = await fetch(`http://localhost:8000/api/property-devices/${deviceId}`, {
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
              return (
                <div key={categoryId} style={{ marginBottom: "20px", border: "1px solid #ddd", padding: "15px", borderRadius: "5px" }}>
                  <h4 style={{ marginBottom: "10px" }}>{categoryName}</h4>
                  <table border={1} style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr style={{ backgroundColor: "#f5f5f5" }}>
                        <th style={{ padding: "8px", textAlign: "left" }}>Device</th>
                        <th style={{ padding: "8px", textAlign: "left" }}>Description</th>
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
                      {devicesByCategory[categoryId].map((device) => (
                        <tr key={device.id}>
                          <td style={{ padding: "8px" }}>{device.device?.lookup_value || device.device_key}</td>
                          <td style={{ padding: "8px" }}>{device.description || "-"}</td>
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
        categories.map((category) => <CategorySection key={category} onCategoryDetailsUpdated={(categoryDetails, category)=>{setCategoriesDetails({...categoriesDetails,[category]:categoryDetails})}} category={category} />)}
    </div>
    </>
  );
});

ElectricalDevicesList.displayName = "ElectricalDevicesList";

export default ElectricalDevicesList;
