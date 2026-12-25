/**
 * 自定义字段渲染器与工具函数已提取为共享组件 src/components/CustomFields,
 * 此文件仅保留兼容 re-export,新代码请直接 import 共享组件。
 */
export {
  default,
  CustomFieldItem,
  parseFieldOptions,
  parseFieldI18n,
  fieldName,
  buildFieldValueMap,
  serializeFieldValues,
} from '../../../components/CustomFields'
export type { FieldOption, FieldI18nOverride } from '../../../components/CustomFields'
