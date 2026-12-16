import { ArrayNotEmpty, ArrayUnique, IsArray, IsIn, IsOptional } from 'class-validator';
import { DATASET_KEYS } from '../openfootball/datasets';

export class StartImportDto {
  /** Ключи наборов из GET /imports/datasets. Не указано — импортируются все наборы первого этапа */
  @IsOptional()
  @IsArray({ message: 'arrayRequired' })
  @ArrayNotEmpty({ message: 'required' })
  @ArrayUnique({ message: 'datasetDuplicate' })
  @IsIn(DATASET_KEYS, { each: true, message: 'datasetUnknown' })
  datasets?: string[];
}
