import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import ReactQuill from 'react-quill';
import 'react-quill/dist/quill.snow.css';
import { getAuthHeaders } from '../../utils/auth';
import { useNotification } from '../../contexts/NotificationContext';
import { getApiUrl } from '../../utils/apiConfig';

interface SummaryFormProps {}

const SummaryForm: React.FC<SummaryFormProps> = () => {
    const { id : reportId} = useParams<{ id: string }>()
  const { showNotification } = useNotification();
  const navigate = useNavigate();
  const [content, setContent] = useState<string>('');
  const [summaryId, setSummaryId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<{ user: string; date: string } | null>(null);
  
  const defaultContent = `The goal of the GROW project is to enhance economic empowerment and increase prosperity for low-income women and youth, particularly female youth, in the West Bank. The project will seek to achieve this by adopting a gender transformative approach aimed at recognizing, formalizing, and amplifying women's existing roles in key value chains whilst promoting women's increased decision-making and control over income, assets, and productive resources. This project will focus specifically on value chains, where significant potential exists to empower women, including female youth, to move beyond their essential but largely unrecognized roles, ultimately contributing to their increased agency in both economic and social spheres. Towards this end within the renewable energy sector, Grow Project is set to leverage energy-and economic related national policies to advance the recognition of women not only as users of energy, but also as providers and decision makers at all levels of the energy value chain. Such transformation shall result in increased opportunities for women and men to benefit fully from the energy sector's economic and investment opportunities, as well as expand emission reduction opportunities.

Energy Audit aims to reduce energy consumption by a minimum of 20% through the renovation of homes and association buildings, and the renovation primarily targets the consumption of their electrical appliances and building veneer by raising the insulation of walls, roofs, doors and windows. Each building will be studied separately, and the elements related to energy, water and the internal environment will be evaluated to reduce energy consumptionEach building will be studied separately, and the elements related to energy, water and the internal environment will be evaluated in order to reduce energy consumption. In addition, the auditor will provide advice and guidance on saving energy for the target groups.

An energy Audit study was performed for "Rummanah Charity Association buildings" the kindergarten and the association building in Rummanah village in Jenin city. The study objective was to obtain an overview of existing energy consuming systems related to lighting and electrical appliances, heating and cooling systems. T o identify areas of inefficiencies and develop economically feasible technical solutions for reducing energy consumption and improving efficiency.


Walk-through and data collections wereas performed to count the area of the building, number of devices, number of occupancies, getting more details from the employees, to determine the consumption of each device if possible. Energy savings opportunities for the major systems that consumed energy have been identified, which include electrical appliances, and no/low-cost opportunities.

`;

  useEffect(() => {
    if (!reportId) {
      console.error("Report ID is required to add a summary.");
      navigate("/");
      return;
    }

    // Try to load existing summary
    const loadSummary = async () => {
      try {
        // First, try to find summary by report_id
        const response = await fetch(`${getApiUrl()}/report-summaries?report_id=${reportId}`, {
          method: "GET",
          headers: getAuthHeaders(),
        });

        if (response.ok) {
          const data = await response.json();
          if (data && data.length > 0) {
            const summary = data[0];
            setSummaryId(summary.id);
            setContent(summary.content || defaultContent);
            if (summary.updater) {
              setLastUpdated({
                user: summary.updater.name,
                date: new Date(summary.updated_at).toLocaleString(),
              });
            } else if (summary.creator) {
              setLastUpdated({
                user: summary.creator.name,
                date: new Date(summary.created_at).toLocaleString(),
              });
            }
          } else {
            setContent(defaultContent);
          }
        } else {
          setContent(defaultContent);
        }
      } catch (error) {
        console.error("Error loading summary:", error);
        setContent(defaultContent);
      } finally {
        setLoading(false);
      }
    };

    loadSummary();
  }, [reportId, navigate, defaultContent]);
    
  const handleContentChange = (value: string) => {
    setContent(value);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    
    try {
      const url = summaryId 
        ? `${getApiUrl()}/report-summaries/${summaryId}`
        : `${getApiUrl()}/report-summaries`;
      const method = summaryId ? 'PUT' : 'POST';
      
      const response = await fetch(url, {
        method,
        headers: getAuthHeaders(),
        body: JSON.stringify({
          report_id: reportId,
          content,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to save summary');
      }

      const data = await response.json();
      if (data.updater) {
        setLastUpdated({
          user: data.updater.name,
          date: new Date(data.updated_at).toLocaleString(),
        });
      }
      
      showNotification(summaryId ? 'Summary updated successfully' : 'Summary added successfully', 'success');
      if (!summaryId) {
        setSummaryId(data.id);
      }
      // Navigate to next step after successful save
      navigate(`/add-introduction-report/${reportId}`);
    } catch (error) {
      console.error("Error saving summary:", error);
      showNotification('Error saving summary', 'error');
    }
  };

  if (loading) {
    return <div className="p-4">Loading...</div>;
  }

  return (
    <div className="p-4">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
        <h2 className="text-lg font-bold">{summaryId ? 'Edit Summary' : 'Add Summary'} for Report #{reportId}</h2>
        {lastUpdated && (
          <div style={{ fontSize: "14px", color: "#666" }}>
            Last updated by <strong>{lastUpdated.user}</strong> on {lastUpdated.date}
          </div>
        )}
      </div>
      <form onSubmit={handleSubmit}>
        <div className="mb-4">
          <label htmlFor="content" className="block text-sm font-medium mb-2">Summary Content</label>
          <ReactQuill
            theme="snow"
            value={content}
            onChange={handleContentChange}
            placeholder="Write the report summary with styling..."
            className="bg-white"
          />
        </div>
        <div style={{ display: "flex", gap: "10px", marginTop: "20px" }}>
          <button 
            type="button"
            onClick={()=>{navigate(`/add-abbreviations-report/${reportId}`)}} 
            className="bg-red-600 hover:bg-red-700 p-2 text-white rounded transition-colors"
          >
            Previous Step
          </button>
          <button type="submit" className="p-2 bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors">
            Save & Next Step
          </button>
        </div>
      </form>
    </div>
  );
};

export default SummaryForm;
