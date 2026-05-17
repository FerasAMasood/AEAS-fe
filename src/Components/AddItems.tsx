import { JSXElementConstructor, Key, ReactElement, ReactNode, ReactPortal, useEffect, useState, useCallback } from "react";
import { useQuery } from "react-query";
import { fetchData } from "../api/api";

function isCoolingRoomCategory(label: string | undefined): boolean {
  return Boolean(label && label.toLowerCase().includes("cooling room"));
}

const AddItems = ({
  itemList,
  onItemIadded,
  category,
  categoryLabel,
}: {
  itemList: Array<string>;
  onItemIadded: (item: string, details: { [key: string]: string }) => void;
  category: string;
  categoryLabel?: string;
}) => {
  const [selectedItem, setSelectedItem] = useState<string>();
  const [details, setDetails] = useState<{ [key: string]: string }>({ factor: "1" });
  const { data: items, isLoading, isError } = useQuery(`lookup-devices-${category}`, () =>
    fetchData("lookups-search/?lookup_table=property_devices&lookup_field=devices&category=" + category)
  );
  const [totalConsumption, setTotalConsumption] = useState<number>(0);
  const updateDetails = useCallback((key: string, value: string) => {
    setDetails((currDetails) => ({ ...currDetails, [key]: value }));
  }, []);

  const cooling = isCoolingRoomCategory(categoryLabel);

  useEffect(() => {
    const factor = parseFloat(details["factor"] ?? "1") || 1;
    if (cooling) {
      const v = parseFloat(details["voltage"] || "");
      const i = parseFloat(details["current_amps"] || "");
      const pf = parseFloat(details["power_factor"] || "");
      const qty = parseFloat(details["quantity"] || "");
      const op = parseFloat(details["op_hours"] || "");
      if (v > 0 && i > 0 && pf > 0 && qty > 0 && op >= 0) {
        const wattage = v * i * pf;
        const total = wattage * qty * op * factor;
        const totalStr = total.toFixed(2);
        const wattStr = wattage.toFixed(4);
        setTotalConsumption(parseFloat(totalStr));
        setDetails((currDetails) => {
          if (
            currDetails["total_consumption"] === totalStr &&
            currDetails["wattage"] === wattStr
          ) {
            return currDetails;
          }
          return {
            ...currDetails,
            wattage: wattStr,
            total_consumption: totalStr,
          };
        });
      }
      return;
    }
    if (details["wattage"] && details["quantity"] && details["op_hours"]) {
      const total =
        parseFloat(details["wattage"]) *
        parseFloat(details["quantity"]) *
        parseFloat(details["op_hours"]) *
        factor;
      setTotalConsumption(parseFloat(total.toFixed(2)));
      setDetails((currDetails) => {
        if (currDetails["total_consumption"] !== total.toFixed(2)) {
          return { ...currDetails, total_consumption: total.toFixed(2) };
        }
        return currDetails;
      });
    }
  }, [details, cooling]);

  useEffect(() => {
    if (selectedItem === "Fluorescent") {
      setDetails((currDetails) => ({ ...currDetails, factor: "1.1" }));
    }
    updateDetails("device_key", selectedItem ? selectedItem : items ? items[0]["lookup_key"] : "");
  }, [selectedItem, items, updateDetails]);

  const standardFields = (
    <>
      <td>
        <input placeholder="" onChange={(e) => updateDetails("wattage", e.target.value)} />
      </td>
      <td>
        <input placeholder="" onChange={(e) => updateDetails("quantity", e.target.value)} />
      </td>
      <td>
        {true ? (
          <input
            title=""
            placeholder="ballast factor"
            value={selectedItem === "Fluorescent" ? 1.1 : 1}
            onChange={(e) => updateDetails("factor", e.target.value)}
          />
        ) : (
          "1"
        )}
      </td>
      <td>
        <input placeholder="" onChange={(e) => updateDetails("op_hours", e.target.value)} />
      </td>
      <td>
        <input placeholder="" disabled value={totalConsumption} />
      </td>
    </>
  );

  const coolingFields = (
    <>
      <td>
        <input
          placeholder="V"
          onChange={(e) => updateDetails("voltage", e.target.value)}
        />
      </td>
      <td>
        <input
          placeholder="A"
          onChange={(e) => updateDetails("current_amps", e.target.value)}
        />
      </td>
      <td>
        <input
          placeholder="0–1"
          onChange={(e) => updateDetails("power_factor", e.target.value)}
        />
      </td>
      <td>
        <input placeholder="" readOnly value={details["wattage"] || ""} title="V × I × PF (W)" />
      </td>
      <td>
        <input placeholder="" onChange={(e) => updateDetails("quantity", e.target.value)} />
      </td>
      <td>
        <input
          placeholder="1"
          value={details["factor"] ?? "1"}
          onChange={(e) => updateDetails("factor", e.target.value)}
        />
      </td>
      <td>
        <input placeholder="" onChange={(e) => updateDetails("op_hours", e.target.value)} />
      </td>
      <td>
        <input placeholder="" disabled value={totalConsumption} />
      </td>
    </>
  );

  return (
    <div>
      {categoryLabel ? `${categoryLabel} (id ${category})` : category}
      <table className="items-table" style={{ maxWidth: "90%" }}>
        <tbody>
          <tr>
            <th>Description</th>
            <th>Item</th>
            {cooling ? (
              <>
                <th>Voltage (V)</th>
                <th>Current (A)</th>
                <th>Power factor</th>
                <th>Power (W)</th>
                <th>Quantity</th>
                <th>Factor</th>
                <th>operation hours (Annual)</th>
                <th>Consumption (KWH/year)</th>
              </>
            ) : (
              <>
                <th>power consumption (KWH)</th>
                <th>Quantity</th>
                <th>{category === "20" ? "Balast factor" : "Power factor"}</th>
                <th>operation hours (Annual)</th>
                <th>Consumption (KWH/year)</th>
              </>
            )}
            <th>ِAuditor notes</th>
          </tr>
          {!isLoading && !isError && items?.length && (
            <tr>
              <td>
                <input
                  className="description"
                  onChange={(e) => updateDetails("description", e.target.value)}
                />
              </td>
              <td>
                {!isError && !isLoading && (
                  <select value={selectedItem} onChange={(e) => setSelectedItem(e?.target?.value)}>
                    {items.map(
                      (item: {
                        lookup_key: Key | null | undefined;
                        lookup_value:
                          | string
                          | number
                          | boolean
                          | ReactElement<any, string | JSXElementConstructor<any>>
                          | Iterable<ReactNode>
                          | ReactPortal
                          | null
                          | undefined;
                      }) => {
                        return <option key={item.lookup_key}>{item.lookup_value}</option>;
                      }
                    )}
                  </select>
                )}
              </td>
              {cooling ? coolingFields : standardFields}
              <td>
                <input className="audtiorNotes" />
              </td>
              <td>
                <button
                  onClick={() => {
                    onItemIadded(selectedItem || items[0]["lookup_key"], details);
                  }}
                >
                  Add
                </button>
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {!items?.length && <div>No items to add</div>}
    </div>
  );
};
export default AddItems;
