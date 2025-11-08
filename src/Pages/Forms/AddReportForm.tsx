import React, { useEffect, useState } from 'react';
import Select from 'react-select';
import DatePicker from 'react-datepicker';
import axios from 'axios';
import { format } from 'date-fns';
import 'react-datepicker/dist/react-datepicker.css';
import { useNavigate, useParams } from 'react-router-dom';
import { useNotification } from '../../contexts/NotificationContext';
import { getAuthHeaders } from '../../utils/auth';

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
  const navigate = useNavigate();
  const { showNotification } = useNotification();

  useEffect(() => {
    fetch('http://localhost:8000/api/properties', {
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
  }, []);

  useEffect(() => {
    if (!report_id) {
      return;
    }
    fetch(`http://localhost:8000/api/reports/${report_id}`, {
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
        if (!prop_id || prop_id === '0') {
          const id = parseInt(data.property_id);
          const property = properties.find((option: PropertyOption) => option.value === id) ?? null;
          setSelectedProperty(property);
        }
      })
      .catch(error => {
        console.error("Error fetching report:", error);
      });
  }, [report_id, properties]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();

    const reportData = new FormData();
    reportData.append('property_id', selectedProperty?.value.toString() || '');
    reportData.append('report_title', reportTitle);
    reportData.append('auditor_name', auditorName);
    reportData.append('date', date.toISOString().split('T')[0]);
    if (image) {
      reportData.append('cover_image', image);
    }

    const url = report_id
      ? `http://localhost:8000/api/reports/${report_id}`
      : 'http://localhost:8000/api/reports/';
    const method = report_id ? 'PUT' : 'POST';

    // Get auth token for headers
    const token = localStorage.getItem('auth_token');
    const headers: HeadersInit = {
      'Authorization': token ? `Bearer ${token}` : '',
    };

    fetch(url, {
      method,
      headers,
      body: reportData,
    })
      .then(async response => {
        const data = await response.json();
        
        if (!response.ok) {
          showNotification(data.message || "Error submitting report. Please try again.", 'error');
          return;
        }

        // When creating, data.report.id; when updating, data.id
        const reportData = data.report || data;
        const reportId = report_id || reportData.id;
        
        if (!reportId) {
          console.error("Report ID not found in response:", data);
          showNotification("Error: Could not get report ID. Please try again.", 'error');
          return;
        }

        // Update last update info if we got it back
        if (reportData.updated_at) {
          const date = new Date(reportData.updated_at);
          const formattedDate = format(date, "PPpp");
          const userName = reportData.updater?.name || reportData.creator?.name || 'admin';
          setLastUpdate({ date: formattedDate, user: userName });
        }
        
        navigate(`/add-abbreviations-report/${reportId}`);
      })
      .catch(error => {
        console.error("Error submitting report:", error);
        showNotification("Error submitting report. Please try again.", 'error');
      });
  };

  const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] || null;
    setImage(file);
  };

  return (
    <form onSubmit={handleSubmit}  encType="multipart/form-data" className="p-4 space-y-4">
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
      </div>

      {lastUpdate && (
        <div>Last updated: {lastUpdate.date} by <b><i>{lastUpdate.user}</i></b></div>
      )}

      <button type="submit" className="bg-blue-600 mt-4 p-2 text-white rounded">
        Next Step
      </button>
    </form>
  );
};

export default AddReportForm;
