// @ts-nocheck
import { useEffect, useState } from "react";
import AddItems from "./AddItems";
import { categories, categoriesDetails, categoriesNames } from "../constants";
import ItemDetails from "./ItemView/ItemDetails";

const CategorySection = (props: { category: string, onCategoryDetailsUpdated: (details:{
    [key: string]: { [key: string]: string };
  }, category:string)=>void}) => {
  const { category, onCategoryDetailsUpdated } = props;
  const [items, setItems] = useState<Array<string>>([]);
  const [itemsDetails, setItemsDetails] = useState<{
    [key: string]: { [key: string]: string };
  }>({});
  useEffect(()=>{
    onCategoryDetailsUpdated(itemsDetails, category);
  },[itemsDetails])

  return (
    <div className="category-section">
      {/* <h4>{categoriesNames[category]} {category}</h4> */}
      <AddItems
        category={category}
        itemList={categories[category] || []}
        onItemIadded={(item, details) => {
          setItems([...items, item]);
          setItemsDetails({ ...itemsDetails, [`${items.length}`]: details });
        }}
      ></AddItems>
      <table
        className="category-item-list"
        border={1}
        style={{ width: "50%", margin: "10px" }}
      >
        <tbody>
        {items?.length > 0 &&
          items.map((item, index) => (
            <tr key={`${item}-${index}`}>
              <td>{item}</td>
              {Object.keys(itemsDetails[index]).map((key, i)=>(key !== 'factor' || item === 'Fluorescent') ? <td key={`${key}-${item}-${index}-${i}`}>{itemsDetails[index][key]}</td> : <td>-</td>)}
            </tr>
          ))}
          </tbody>
      </table>
    </div>
  );
};
export default CategorySection;
