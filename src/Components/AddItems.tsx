import { JSXElementConstructor, Key, ReactElement, ReactNode, ReactPortal, useEffect, useState, useCallback } from "react";
import { useQuery } from "react-query";
import { fetchData } from "../api/api";

const AddItems = ({itemList, onItemIadded, category}:{itemList:Array<string>, onItemIadded:(item:string,details:{[key:string]:string})=>void, category: string})=>{
    const [selectedItem, setSelectedItem] = useState<string>()
    const [details, setDetails] = useState<{[key:string]:string}>({'factor':'1'});
    // NOTE: Backend API should include category_id in WHERE clause when retrieving device names
    // to prevent collisions when two devices in different categories have the same device_key
    const { data:items, isLoading, isError } = useQuery(`lookup-devices-${category}`, () =>
        fetchData("lookups-search/?lookup_table=property_devices&lookup_field=devices&category="+category)
      );
      const [totalConsumption, setTotalConsumption] = useState<GLfloat>(0.0);
    const updateDetails = useCallback((key:string, value:string)=>{
       setDetails((currDetails) => ({...currDetails, [key]:value}))
    }, [])
    useEffect(()=>{
        const factor = parseFloat(details['factor'] ?? 1);
        if (details['wattage'] && details['quantity'] && details['op_hours']) {
            let total = parseFloat(details['wattage']) * parseFloat(details['quantity']) * parseFloat(details['op_hours']) * factor;
            setTotalConsumption(parseFloat(total.toFixed(2)));
            setDetails(currDetails=>{
                if (currDetails['total_consumption'] !== total.toFixed(2)) return {...currDetails, 'total_consumption':total.toFixed(2)} 
                return currDetails;
            })
        }
    }, [details])
    
    useEffect(()=>{
        if (selectedItem === 'Fluorescent') {
            setDetails((currDetails) => ({...currDetails, 'factor': '1.1'}))
        }
        updateDetails('device_key', selectedItem ? selectedItem : items ? items[0]['lookup_key'] : "");
    }, [selectedItem, items, updateDetails])
    const detailsFields = (
        <>
            <td><input placeholder=""    onChange={(e)=>{updateDetails('wattage', e.target.value)}}/></td>
            <td><input placeholder="" onChange={(e)=>{updateDetails('quantity', e.target.value)}}/></td>
            <td>{(true ) ? (<input title='' placeholder="ballast factor" value={selectedItem === 'Fluorescent' ? 1.1 : 1} onChange={(e)=>{updateDetails('factor', e.target.value)}}/>): '1'}</td>
            <td><input placeholder=""   onChange={(e)=>{updateDetails('op_hours', e.target.value)}}/></td>
            <td><input placeholder="" disabled value={totalConsumption}/></td>
        </>
    )
    return (
        <div>
            {category}
            <table className="items-table"style={{maxWidth:'90%'}}>
                <tbody>
                    <tr>
                        <th>Description</th>
                        <th>Item</th>
                        <th>power consumption (KWH)</th>
                        <th>Quantity</th>
                        <th>{category === '20' ? 'Balast factor' : 'Power factor'}</th>
                        <th>operation hours (Annual)</th>
                        <th>Consumption (KWH/year)</th>
                        <th>ِAuditor notes</th>

                    </tr>
            {!isLoading && !isError && items?.length && (
                <tr>
                <td><input className="description"   onChange={(e)=>{updateDetails('description', e.target.value)}}/></td>
                <td>{(!isError && !isLoading) && (<select value={selectedItem} onChange={(e)=>setSelectedItem(e?.target?.value)}>
                {items.map(
                    (item: { lookup_key: Key | null | undefined; lookup_value: string | number | boolean | ReactElement<any, string | JSXElementConstructor<any>> | Iterable<ReactNode> | ReactPortal | null | undefined; })=>{
                        return <option key={item.lookup_key}>{item.lookup_value}</option>;   
                    }
                )
                }
            </select>)}
            </td>
            {detailsFields}
            <td><input className="audtiorNotes" /></td>
            <td><button onClick={()=>{onItemIadded(selectedItem || items[0]['lookup_key'], details)}}>Add</button></td>
            </tr>)}
            </tbody>
            </table>
            {!items?.length && (<div>No items to add</div>)}
        </div>
    )
}
export default AddItems;