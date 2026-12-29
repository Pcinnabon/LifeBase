import {
  Banknote,
  BriefcaseBusiness,
  Car,
  FileText,
  Heart,
  House,
  PawPrint,
  Plane,
  ShoppingBag,
  Sprout,
  Stethoscope,
  Tag,
  type LucideIcon,
} from 'lucide-react'
import type { ErrandLabelIcon } from '@/api/generated'

/** The signs a label can have. */
export const LABEL_ICONS: Record<ErrandLabelIcon, LucideIcon> = {
  tag: Tag,
  home: House,
  family: Heart,
  car: Car,
  papers: FileText,
  health: Stethoscope,
  work: BriefcaseBusiness,
  money: Banknote,
  shopping: ShoppingBag,
  trip: Plane,
  garden: Sprout,
  pet: PawPrint,
}
