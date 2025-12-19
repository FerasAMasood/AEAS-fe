import React, { useEffect, useState } from 'react';
import Select from 'react-select';
import DatePicker from 'react-datepicker';
import { format } from 'date-fns';
import 'react-datepicker/dist/react-datepicker.css';
import { useNavigate, useParams } from 'react-router-dom';
import { useNotification } from '../../contexts/NotificationContext';
import { getAuthHeaders } from '../../utils/auth';
import { api } from '../../api';
import PageTitle from '../../Components/PageTitle';
import { getApiUrl } from '../../utils/apiConfig';

interface PropertyOption {
  value: number;
  label: string;
}

const AddReportForm: React.FC = () => {
  const [properties, setProperties] = useState<PropertyOption[]>([]);
  const { prop_id, report_id } = useParams<{ prop_id: string, report_id: string }>();
  const [selectedProperty, setSelectedProperty] = useState<PropertyOption | null>(null);
  const [reportTitle, setReportTitle] = useState('');
  const [auditorName, setAuditorName] = useState('Saja Sammour');
  const [date, setDate] = useState<Date>(new Date());
  const [lastUpdate, setLastUpdate] = useState<{ date: string; user: string } | null>(null);
  const [image, setImage] = useState<File | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const navigate = useNavigate();
  const { showNotification } = useNotification();

  useEffect(() => {
    fetch(`${getApiUrl()}/properties`, {
      method: 'GET',
      headers: getAuthHeaders(),
    })
      .then(response => response.json())
      .then(data => {
        const propertyOptions = data.map((property: { id: number, property_name: string }) => ({
          value: property.id,
          label: property.property_name,
        }));
        if (prop_id) {
          const id = parseInt(prop_id, 10);
          const property = propertyOptions.find((option: PropertyOption) => option.value === id);
          setSelectedProperty(property);
        }
        setProperties(propertyOptions);
      })
      .catch(error => {
        console.error("Error fetching properties:", error);
      });
  }, [prop_id]);

  useEffect(() => {
    if (!report_id) {
      return;
    }
    fetch(`${getApiUrl()}/reports/${report_id}`, {
      method: 'GET',
      headers: getAuthHeaders(),
    })
      .then(response => response.json())
      .then(data => {
        setReportTitle(data.report_title);
        setAuditorName(data.auditor_name);
        setDate(new Date(data.date));
        const date = new Date(data.updated_at);
        const formattedDate = format(date, "PPpp");
        const userName = data.updater?.name || data.creator?.name || 'admin';
        setLastUpdate({ date: formattedDate, user: userName });
        // If cover_image exists and is a base64 string, set it
        if (data.cover_image) {
          if (data.cover_image.startsWith('data:')) {
            setImageBase64(data.cover_image);
          } else {
            // If it's a URL, we'll need to convert it to base64
            // For now, just set it as null and user can re-upload
            setImageBase64(null);
          }
        }
        if (!prop_id || prop_id === '0') {
          const id = parseInt(data.property_id);
          const property = properties.find((option: PropertyOption) => option.value === id) ?? null;
          setSelectedProperty(property);
        }
      })
      .catch(error => {
        console.error("Error fetching report:", error);
      });
  }, [report_id, properties, prop_id]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    // Validate required fields
    if (!selectedProperty) {
      showNotification("Please select a property", 'error');
      return;
    }

    if (!reportTitle.trim()) {
      showNotification("Please enter a report title", 'error');
      return;
    }

    if (!auditorName.trim()) {
      showNotification("Please enter an auditor name", 'error');
      return;
    }

    const reportData = new FormData();
    reportData.append('property_id', selectedProperty.value.toString());
    reportData.append('report_title', reportTitle.trim());
    reportData.append('auditor_name', auditorName.trim());
    reportData.append('date', date.toISOString().split('T')[0]);
    
    // Only send image if it's a new file upload (not base64 from existing report)
    // The backend will keep the existing image if we don't send a new one
    if (image) {
      reportData.append('cover_image', image);
    }

    // Debug: Log what we're sending
    console.log('Submitting report:', {
      report_id,
      property_id: selectedProperty.value,
      report_title: reportTitle.trim(),
      auditor_name: auditorName.trim(),
      date: date.toISOString().split('T')[0],
      hasImage: !!image
    });

    // Debug: Log FormData contents
    console.log('FormData contents:');
    const formDataEntries = Array.from(reportData.entries());
    formDataEntries.forEach(([key, value]) => {
      console.log(key + ': ' + value);
    });

    try {
      let response;
      if (report_id) {
        // Update existing report
        // Use POST for updates with FormData (Laravel doesn't parse multipart/form-data for PUT)
        console.log('Updating report:', report_id);
        response = await api.post(`/reports/${report_id}/update`, reportData);
      } else {
        // Create new report
        console.log('Creating new report');
        response = await api.post('/reports', reportData);
      }

      console.log('API Response:', response.data);
      const data = response.data;
      
      // When creating, data.report.id; when updating, data.id
      const savedReport = data.report || data;
      const reportId = report_id || savedReport.id;
      
      if (!reportId) {
        console.error("Report ID not found in response:", data);
        showNotification("Error: Could not get report ID. Please try again.", 'error');
        return;
      }

      // Verify the report was actually saved by checking if we have the data
      if (!savedReport || (!savedReport.report_title && !savedReport.id)) {
        console.error("Invalid response data:", data);
        showNotification("Error: Report data is invalid. Please try again.", 'error');
        return;
      }

      // Update last update info if we got it back
      if (savedReport.updated_at) {
        const date = new Date(savedReport.updated_at);
        const formattedDate = format(date, "PPpp");
        const userName = savedReport.updater?.name || savedReport.creator?.name || 'admin';
        setLastUpdate({ date: formattedDate, user: userName });
      }
      
      // Show success notification
      showNotification(report_id ? "Report updated successfully!" : "Report created successfully!", 'success');
      
      // Navigate to document builder page
      navigate(`/reports/report-builder/${reportId}`);
    } catch (error: any) {
      console.error("Error submitting report:", error);
      
      // Handle validation errors
      if (error.response?.status === 422 && error.response.data?.errors) {
        const errorMessages = Object.values(error.response.data.errors).flat().join(', ');
        showNotification(`Validation error: ${errorMessages}`, 'error');
      } else {
        showNotification(
          error.response?.data?.message || 
          error.message || 
          "Error submitting report. Please try again.", 
          'error'
        );
      }
    }
  };

  const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] || null;
    setImage(file);
    
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64String = reader.result as string;
        setImageBase64(base64String);
      };
      reader.onerror = () => {
        showNotification('Failed to read image file', 'error');
        setImageBase64(null);
      };
      reader.readAsDataURL(file);
    } else {
      setImageBase64(null);
    }
  };

  return (
    <form onSubmit={handleSubmit}  encType="multipart/form-data" className="p-4 space-y-4">
      <PageTitle title={report_id ? "Edit Report" : "Add Report"} />
      <div>
        <label htmlFor="reportTitle" className="block text-sm font-medium">Report Title</label>
        <input
          type="text"
          id="reportTitle"
          value={reportTitle}
          onChange={(e) => setReportTitle(e.target.value)}
          className="mt-1 p-2 border rounded w-full"
          required
        />
      </div>

      <div>
        <label htmlFor="property" className="block text-sm font-medium">Property</label>
        <Select
          id="property"
          options={properties}
          value={selectedProperty}
          onChange={(option) => setSelectedProperty(option as PropertyOption)}
          isSearchable
          placeholder="Select a property"
          isDisabled={!!prop_id}
        />
      </div>

      <div>
        <label htmlFor="date" className="block text-sm font-medium">Date</label>
        <DatePicker
          id="date"
          selected={date}
          onChange={(selectedDate) => setDate(selectedDate || new Date())}
          className="mt-1 p-2 border rounded w-full"
        />
      </div>

      <div>
        <label htmlFor="auditorName" className="block text-sm font-medium">Auditor Name</label>
        <input
          type="text"
          id="auditorName"
          value={auditorName}
          onChange={(e) => setAuditorName(e.target.value)}
          className="mt-1 p-2 border rounded w-full"
        />
      </div>

      <div>
        <label htmlFor="image" className="block text-sm font-medium">Upload Image</label>
        <input
          type="file"
          id="image"
          accept="image/*"
          onChange={handleImageChange}
          className="mt-1 p-2 border rounded w-full"
        />
        {imageBase64 && (
          <div className="mt-2">
            <img 
              src={imageBase64} 
              alt="Cover preview" 
              className="max-w-xs max-h-48 border rounded"
            />
          </div>
        )}
      </div>

      {lastUpdate && (
        <div>Last updated: {lastUpdate.date} by <b><i>{lastUpdate.user}</i></b></div>
      )}

      <button type="submit" className="bg-blue-600 hover:bg-blue-700 mt-4 p-2 text-white rounded transition-colors">
        Next Step
      </button>
    </form>
  );
};

export default AddReportForm;
