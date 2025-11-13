import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import ReactQuill from 'react-quill';
import 'react-quill/dist/quill.snow.css';
import { getAuthHeaders } from '../../utils/auth';
import { useNotification } from '../../contexts/NotificationContext';

interface IntroductionFormProps {}
const IntroductionForm: React.FC<IntroductionFormProps> = () => {
    const { id : reportId} = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { showNotification } = useNotification();
  
  const [content, setContent] = useState<string>('');
  const [introductionId, setIntroductionId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<{ user: string; date: string } | null>(null);

  const defaultContent = `Energy audit (EA) is the process of evaluating energy consumption in a specific facility to discover the causes of wasting electrical energy. It involves identifying opportunities to save energy and providing recommendations to improve energy efficiency and reducing losses in terms of electrical energy. Additionally, energy audits explore the possibility of applying energy saving technologies, appliances and equipment, thus decreasing costs on the energy consumers and increasing their awareness about how to rationalizing electricity consumption and efficient use of energy. Energy audits contribute to environmental sustainability by reducing carbon emissions and harmful gases.
 An energy audit (EA) conducted for [property_name], which is located in [property_address], The audit was conducted by [auditor_name]. 
Before the site visit, we were provided with essential information by the property owner, such as Such as electrical bills for the last three years, fuel consumption, number of air conditioners and their capacity in tons, type of lighting LED/fluorescent, etc.
A comprehensive tour of the building was conducted, and the data collection process began. All possible information about the building's systems and electrical devices was gathered, and the necessary notes were taken. For the lighting system, a LUX meter was used, and in each room, the number of lighting units was recorded, along with their type, wattage, operating time and any faulty units. Regarding the cooling and heating system, the number of air conditioners and their capacity in tons were noted with operating time and any faulty units. A device was used to measure the temperature and humidity in each room to determine if the environment was suitable for the comfort zone of the staff and patients. Additionally, all electrical devices were surveyed as much as possible with their nameplates and necessary information about it collected. By the end of the visit, a clear understanding was formed regarding the systems with the highest electricity consumption and potential energy-saving opportunities.
After completing the data collection, the analysis of the electricity bills began, and the data obtained during the field visit was organized into a table to identify the necessary useful information. Each system (lighting, air conditioners, and electrical appliances) was analyzed separately to determine its total consumption and achieve an energy balance. Upon finishing the data analysis, energy-saving opportunities were identified, and financial calculations along with the savings percentage for each opportunity were conducted.
`;

  useEffect(() => {
    if (!reportId) {
      console.error("Report ID is required to add an introduction.");
      navigate("/");
      return;
    }

    // Load report data and existing introduction
    const loadData = async () => {
      try {
        // Load report data first
        const reportResponse = await fetch(`http://localhost:8000/api/reports/${reportId}`, {
          method: "GET",
          headers: getAuthHeaders(),
        });

        if (reportResponse.ok) {
          const reportData = await reportResponse.json();
          let filledData = defaultContent.replace('[property_name]', reportData.property?.property_name || '[property_name]');
          filledData = filledData.replace('[property_address]', reportData.property?.property_address || '[property_address]');
          filledData = filledData.replace('[auditor_name]', reportData.auditor_name || '[auditor_name]');
          
          // Try to load existing introduction
          const introResponse = await fetch(`http://localhost:8000/api/report-introductions/${reportId}`, {
            method: "GET",
            headers: getAuthHeaders(),
          });

          if (introResponse.ok) {
            const introData = await introResponse.json();
            setIntroductionId(introData.id);
            setContent(introData.content || filledData);
            if (introData.updater) {
              setLastUpdated({
                user: introData.updater.name,
                date: new Date(introData.updated_at).toLocaleString(),
              });
            } else if (introData.creator) {
              setLastUpdated({
                user: introData.creator.name,
                date: new Date(introData.created_at).toLocaleString(),
              });
            }
          } else {
            setContent(filledData);
          }
        } else {
          setContent(defaultContent);
        }
      } catch (error) {
        console.error("Error loading data:", error);
        setContent(defaultContent);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [reportId, navigate]);

  const handleContentChange = (value: string) => {
    setContent(value);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    
    try {
      const url = introductionId
        ? `http://localhost:8000/api/report-introductions/${introductionId}`
        : 'http://localhost:8000/api/report-introductions';
      const method = introductionId ? 'PUT' : 'POST';
      
      const response = await fetch(url, {
        method,
        headers: getAuthHeaders(),
        body: JSON.stringify({
          report_id: reportId,
          content,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to save introduction');
      }

      const data = await response.json();
      if (data.updater) {
        setLastUpdated({
          user: data.updater.name,
          date: new Date(data.updated_at).toLocaleString(),
        });
      }
      
      if (!introductionId) {
        setIntroductionId(data.id);
      }
      
      showNotification(introductionId ? 'Introduction updated successfully' : 'Introduction added successfully', 'success');
      navigate(`/reports/report-builder/${reportId}`);
    } catch (error) {
      console.error("Error saving introduction:", error);
      showNotification('Error saving introduction', 'error');
    }
  };

  if (loading) {
    return <div className="p-4">Loading...</div>;
  }

  return (
    <div className="p-4">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
        <h2 className="text-lg font-bold">{introductionId ? 'Edit Introduction' : 'Add Introduction'} for Report #{reportId}</h2>
        {lastUpdated && (
          <div style={{ fontSize: "14px", color: "#666" }}>
            Last updated by <strong>{lastUpdated.user}</strong> on {lastUpdated.date}
          </div>
        )}
      </div>
      
      <form onSubmit={handleSubmit}>
        <div className="mb-4">
          <label htmlFor="content" className="block text-sm font-medium mb-2">Introduction Content</label>
          <ReactQuill
            theme="snow"
            value={content}
            onChange={handleContentChange}
            placeholder="Write the report introduction with styling..."
            className="bg-white"
          />
        </div>

        <button type="submit" className="mt-4 p-2 bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors">
          Save Introduction
        </button>
      </form>
    </div>
  );
};

export default IntroductionForm;
