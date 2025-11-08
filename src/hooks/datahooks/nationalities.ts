import { useQuery } from 'react-query';
import {fetchData} from '../../utils/fetch';

export const useNationalitiesData = (page=0)=>{
    const t = ()=>{
    }
    return useQuery('fetch-nationalities', () =>
    fetchData(`nationalities${page>0 ? '?page='+page : ''}`))
}