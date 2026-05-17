// @ts-nocheck
import { useEffect, useState } from "react";
import AddItems from "./AddItems";
import { categories } from "../constants";

const CategorySection = (props: {
  categoryKey: string;
  categoryLabel: string;
  onCategoryDetailsUpdated: (
    details: { [key: string]: { [key: string]: string } },
    categoryKey: string
  ) => void;
}) => {
  const { categoryKey, categoryLabel, onCategoryDetailsUpdated } = props;
  const [items, setItems] = useState<Array<string>>([]);
  const [itemsDetails, setItemsDetails] = useState<{
    [key: string]: { [key: string]: string };
  }>({});
  useEffect(() => {
    onCategoryDetailsUpdated(itemsDetails, categoryKey);
  }, [itemsDetails, categoryKey, onCategoryDetailsUpdated]);

  return (
    <div className="category-section">
      {/* <h4>{categoriesNames[category]} {category}</h4> */}
      <AddItems
        category={categoryKey}
        categoryLabel={categoryLabel}
        itemList={categories[categoryKey] || []}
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
