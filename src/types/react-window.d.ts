declare module 'react-window' {
  import { CSSProperties, ReactNode } from 'react';

  export interface ListChildComponentProps {
    index: number;
    style: CSSProperties;
    data?: any;
    isScrolling?: boolean;
  }

  export interface FixedSizeListProps {
    children: (props: ListChildComponentProps) => ReactNode;
    className?: string;
    height: number | string;
    initialScrollOffset?: number;
    innerRef?: React.Ref<any>;
    innerElementType?: React.ElementType;
    itemCount: number;
    itemData?: any;
    itemKey?: (index: number, data: any) => any;
    itemSize: number;
    onItemsRendered?: (props: {
      overscanStartIndex: number;
      overscanStopIndex: number;
      visibleStartIndex: number;
      visibleStopIndex: number;
    }) => void;
    onScroll?: (props: {
      scrollDirection: 'forward' | 'backward';
      scrollOffset: number;
      scrollUpdateWasRequested: boolean;
    }) => void;
    outerRef?: React.Ref<any>;
    outerElementType?: React.ElementType;
    overscanCount?: number;
    style?: CSSProperties;
    useIsScrolling?: boolean;
    width: number | string;
  }

  export class FixedSizeList extends React.Component<FixedSizeListProps> {}
}
