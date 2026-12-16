<script module lang="ts">
    import { CheckBox } from '@nativescript-community/ui-checkbox';
    import { openFilePicker } from '@nativescript-community/ui-document-picker';
    import { closeBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte5';
    import { TextField } from '@nativescript-community/ui-textfield';
    import { EventData, File, ObservableArray, Utils, View } from '@nativescript/core';
    import { debounce } from '@nativescript/core/utils';
    import { onDestroy } from 'svelte';
    import IconButton from '~/components/common/IconButton.svelte';
    import ListItem from '~/components/common/ListItem.svelte';
    import ListItemAutoSize from '~/components/common/ListItemAutoSize.svelte';
    import SettingsSlider from '~/components/settings/SettingsSlider.svelte';
    import { conditionalEvent } from '@shared/utils/svelte/ui';
    import { lc } from '~/helpers/locale';
    import { accentFontWeight, colors, designStyle, fontScale, fonts } from '~/variables';
    import { styleModernSwitch } from '~/utils/ui/modernSwitch';
    import { Canvas, CanvasView } from '@nativescript-community/ui-canvas';

    export interface IListItem {
        showBottomLine?: boolean;
        iconFontSize?: number;
        subtitleFontSize?: number;
        rightValue?: string | (() => string);
        // modern popover menus: first item of a group, drawn with a separator above
        groupStart?: boolean;
        iconColor?: string | Color;
        rightValueFontSize?: number;
        fontSize?: number;
        html?: any;
        name?: string;
        icon?: string;
        color?: string | Color;
        rippleColor?: string | Color;
        title?: string;
        subtitle?: string;
        type?: string;
        onLinkTap?: (event) => void;
        onLongPress?: (event) => void;
        onDraw?: (item: IListItem, event: { canvas: Canvas; object: CanvasView }) => void;
        [k: string]: any;
    }
    export interface OptionType extends IListItem {
        isPick?: boolean;
        boxType?: string;
        type?: string;
        [k: string]: any;
    }
</script>

<script lang="ts">
    import CollectionViewList from '@nativescript-community/ui-collectionview/svelte5/CollectionView.svelte';
    interface Props {
        title?: string;
        showFilter?: boolean;
        showBorders?: boolean;
        backgroundColor?: string | Color;
        borderRadius?: number;
        rowHeight?: number;
        autofocus?: boolean;
        estimatedItemSize?: boolean;
        autoSize?: boolean;
        isScrollEnabled?: boolean;
        width?: string | number;
        containerColumns?: string;
        autoSizeListItem?: boolean;
        fontWeight?: string | number;
        // the modern title uses the accent weight unless this is set (native iOS alerts have bold titles)
        titleFontWeight?: string;
        options: OptionType[] | ObservableArray<OptionType>;
        onClose?: (value?: OptionType) => void;
        selectedIndex?: number;
        height?: number | string;
        fontSize?: number;
        iconFontSize?: number;
        onlyOneSelected?: boolean;
        onCheckBox?: (item, value, e) => void;
        onChange?: (item, value, e) => void;
        onRightIconTap?: (item, e) => void;
        onLongPress?: (item, e) => void;
        titleProps?: Partial<svelteNative.JSX.LabelAttributes>;
        titleHolderProps?: Partial<svelteNative.JSX.StackLayoutAttributes>;
        subtitleProps?: Partial<svelteNative.JSX.LabelAttributes>;
        templateProps?: Partial<svelteNative.JSX.GridLayoutAttributes> & {
            [k: string]: Partial<svelteNative.JSX.ViewAttributes>;
        };
        component?: typeof ListItem;
        isMenu?: boolean;
        [key: string]: any;
    }
    const {
        autofocus = false,
        autoSize = false,
        autoSizeListItem = false,
        backgroundColor = null,
        borderRadius = 8,
        component: componentProp = null,
        containerColumns = '*',
        estimatedItemSize = true,
        fontSize = 16,
        fontWeight = 'bold',
        height = null,
        iconFontSize = 24,
        isMenu = false,
        isScrollEnabled = true,
        onChange = null,
        onCheckBox = null,
        onClose = null,
        onLongPress = null,
        onlyOneSelected = false,
        onRightIconTap = null,
        options,
        rowHeight = null,
        selectedIndex = -1,
        showBorders = false,
        showFilter = false,
        subtitleProps = {},
        templateProps = {},
        title = null,
        titleFontWeight = null,
        titleHolderProps = {},
        titleProps = {},
        width = '*',
        ...rest
    }: Props = $props();

    let currentlyCheckedItem: OptionType = null;
    const Row = $derived(componentProp ?? (autoSizeListItem ? ListItemAutoSize : ListItem));
    let filter: string = $state(null);
    let appliedFilter: string = $state(null);
    const filteredOptions = $derived(appliedFilter ? options.filter((option) => option.name.indexOf(appliedFilter) !== -1) : options);

    // technique for only specific properties to get updated on store change
    const { colorOnSurface, colorOnSurfaceVariant, colorOutline, colorPrimary } = $derived($colors);
    // modern: regular row titles separated by hairlines, the title in the accent weight
    const modern = $derived($designStyle === 'modern');
    const rowFontWeight = $derived(modern ? 'normal' : fontWeight);
    // popover menus only separate their groups (item.groupStart), dialog and sheet lists separate all rows
    const rowBorders = $derived((modern && !isMenu) || showBorders);

    const updateFilteredDebounce = debounce((value: string) => (appliedFilter = value), 500);
    $effect(() => {
        updateFilteredDebounce(filter);
    });

    function close(value?: OptionType) {
        (onClose || closeBottomSheet)(value);
    }

    let checkboxTapTimer;
    function clearCheckboxTimer() {
        if (checkboxTapTimer) {
            clearTimeout(checkboxTapTimer);
            checkboxTapTimer = null;
        }
    }
    async function onRightTap(item: OptionType, event) {
        onRightIconTap?.(item, event);
    }
    async function onTap(item: OptionType, event) {
        if (item.isPick) {
            try {
                const result = await openFilePicker({
                    extensions: ['file/*'],
                    multipleSelection: false,
                    pickerMode: 0,
                    forceSAF: true
                });
                if (File.exists(result.files[0])) {
                    const file = File.fromPath(result.files[0]);
                    close({ name: file.name, data: { url: file.path }, isPick: true });
                } else {
                    close(null);
                }
            } catch (err) {
                close(null);
            }
        } else if (item.type === 'checkbox' || item.type === 'switch') {
            // we dont want duplicate events so let s timeout and see if we clicking diretly on the checkbox
            // the modernSwitch row holds its switch, list items are wrapped
            const checkboxView = findCheckbox(event.object);
            clearCheckboxTimer();
            checkboxTapTimer = setTimeout(() => {
                checkboxView.checked = !checkboxView.checked;
            }, 10);
        } else {
            close(item);
        }
    }
    let ignoreNextOnCheckBoxChange = false;
    function onCheckedChanged(item, event) {
        // DEV_LOG && console.log('onCheckedChanged', event.value, ignoreNextOnCheckBoxChange);
        clearCheckboxTimer();
        if (ignoreNextOnCheckBoxChange) {
            ignoreNextOnCheckBoxChange = false;
            return;
        }
        ignoreNextOnCheckBoxChange = true;
        if (onlyOneSelected && options instanceof ObservableArray) {
            if (event.value) {
                const oldSelected = currentlyCheckedItem;
                if (oldSelected === item) {
                    ignoreNextOnCheckBoxChange = false;
                    return;
                }
                DEV_LOG && console.log('onlyOneSelected', oldSelected);
                item.value = true;
                currentlyCheckedItem = item;
                if (oldSelected) {
                    const index = options.indexOf(oldSelected);
                    DEV_LOG && console.log('onlyOneSelected1', index);
                    if (index >= 0) {
                        oldSelected.value = false;
                        options.setItem(index, oldSelected);
                    }
                }
                options.setItem(options.indexOf(currentlyCheckedItem), currentlyCheckedItem);
            } else {
                // we dont allow to have none selected
                ignoreNextOnCheckBoxChange = false;
                const checkboxView = findCheckbox(event.object);
                checkboxView.checked = true;
                return;
            }
        }
        onCheckBox?.(item, event.value, event);
        ignoreNextOnCheckBoxChange = false;
    }
    function findCheckbox(target: unknown): CheckBox | null {
        if (!(target instanceof View)) {
            return null;
        }
        const parent = target.parent instanceof View ? target.parent : null;
        return target.getViewById('checkbox') || parent?.getViewById('checkbox') || null;
    }
    onDestroy(() => {
        blurTextField();
    });
    function onTextFieldLoaded(event: EventData) {
        setTimeout(() => {
            DEV_LOG && console.log('onTextFieldLoaded', autofocus);
            if (autofocus) {
                if (event.object instanceof TextField) {
                    event.object.requestFocus();
                }
            } else {
                if (event.object instanceof TextField) {
                    event.object.clearFocus();
                }
            }
        }, 0);
    }
    function blurTextField() {
        Utils.dismissSoftInput();
    }

    // modern popover menus: icon, title and value chip rows separated by full width lines (app/_modern.scss)
    function modernMenuRowClass(item: OptionType) {
        const index = filteredOptions.indexOf(item);
        return 'modernMenuRow' + (index === 0 ? ' modernMenuFirst' : item.groupStart ? ' modernMenuGroupStart' : '');
    }
    function itemTemplateSelector(item) {
        if (modern && isMenu && (!item.type || item.type === 'lefticon')) {
            return 'modernMenu';
        }
        if (modern && isMenu && item.type === 'switch') {
            return 'modernSwitch';
        }
        // modern single choice (selectValue): circle / circle-check rows, a tap picks the option
        if (modern && item.type === 'checkbox' && item.boxType === 'circle' && !onlyOneSelected) {
            return 'modernChoice';
        }
        // modern multi choice: icon, title and a square check on the right
        if (modern && item.type === 'checkbox' && item.boxType !== 'circle') {
            return 'modernCheck';
        }
        if (item.type) {
            return item.type;
        }
        if (autoSizeListItem && item.icon) {
            return 'lefticon';
        }
        if (item.rightIcon) {
            return 'righticon';
        }
        return 'default';
    }
    function onDataPopulated(event) {
        if (selectedIndex !== undefined) {
            if (onlyOneSelected) {
                currentlyCheckedItem = options instanceof ObservableArray ? options.getItem(selectedIndex) : options[selectedIndex];
            }
            if (selectedIndex > 0) {
                event.object.scrollToIndex(selectedIndex, false);
            }
        }
    }
</script>

<!-- popovers and dialogs are separate root views: they do not inherit the root font -->
<gesturerootview class={modern ? 'ns-modern' : ''} columns={containerColumns} rows="auto">
    <gridlayout {backgroundColor} {borderRadius} columns={`${width}`} {height} rows="auto,auto,*" {...rest}>
        {#if title}
            {#if modern}
                <label fontSize={18 * $fontScale} fontWeight={titleFontWeight ?? $accentFontWeight} margin="16 18 6 18" text={title} />
            {:else}
                <label class="actionBarTitle" fontWeight="bold" margin="10 10 0 10" text={title} />
            {/if}
        {/if}
        {#if showFilter}
            <gridlayout borderColor={colorOutline} margin={modern ? '6 14 4 14' : '10 10 0 10'} row={1}>
                <textfield
                    autocapitalizationType="none"
                    backgroundColor="transparent"
                    hint={lc('search')}
                    placeholder={lc('search')}
                    returnKeyType="search"
                    text={filter}
                    variant="outline"
                    verticalTextAlignment="center"
                    onloaded={onTextFieldLoaded}
                    onreturnPress={blurTextField}
                    ontextChange={(event) => (filter = event['value'])} />

                <IconButton
                    col={1}
                    gray={true}
                    horizontalAlignment="right"
                    isHidden={!filter || filter.length === 0}
                    size={40}
                    text="mdi-close"
                    verticalAlignment="middle"
                    ontap={() => {
                        blurTextField();
                        filter = null;
                    }} />
            </gridlayout>
        {/if}
        <CollectionViewList
            {autoSize}
            {estimatedItemSize}
            {isScrollEnabled}
            {itemTemplateSelector}
            items={filteredOptions}
            row={2}
            {rowHeight}
            ondataPopulated={onDataPopulated}
            ios:contentInsetAdjustmentBehavior={2}>
            {#snippet template_checkbox({ item })}
                <Row
                    {borderRadius}
                    columns="auto,*,auto"
                    {fontSize}
                    fontWeight={rowFontWeight}
                    iconFontSize={item.iconFontSize || iconFontSize}
                    {item}
                    mainCol={1}
                    showBottomLine={rowBorders}
                    {subtitleProps}
                    {titleHolderProps}
                    {titleProps}
                    {...templateProps}
                    onLongPress={onLongPress ? (event) => onLongPress(item, event) : null}
                    ontap={(event) => onTap(item, event)}>
                    <checkbox
                        id="checkbox"
                        boxType={item.boxType}
                        checked={item.value}
                        col={item.boxType === 'circle' ? 0 : 2}
                        verticalAlignment="center"
                        oncheckedChange={(event) => onCheckedChanged(item, event)} />
                </Row>
            {/snippet}
            {#snippet template_switch({ item })}
                <Row
                    {borderRadius}
                    columns="auto,*,auto"
                    {fontSize}
                    fontWeight={rowFontWeight}
                    iconFontSize={item.iconFontSize || iconFontSize}
                    {item}
                    mainCol={1}
                    showBottomLine={rowBorders}
                    {subtitleProps}
                    {titleHolderProps}
                    {titleProps}
                    {...templateProps}
                    onLongPress={onLongPress ? (event) => onLongPress(item, event) : null}
                    ontap={(event) => onTap(item, event)}>
                    <switch id="checkbox" checked={item.value} col={1} marginLeft={10} onloaded={styleModernSwitch} oncheckedChange={(event) => onCheckedChanged(item, event)} />
                </Row>
            {/snippet}
            {#snippet template_righticon({ item })}
                <Row
                    {borderRadius}
                    columns="*,auto"
                    {fontSize}
                    fontWeight={rowFontWeight}
                    iconFontSize={item.iconFontSize || iconFontSize}
                    {item}
                    showBottomLine={rowBorders}
                    {subtitleProps}
                    {titleHolderProps}
                    {titleProps}
                    {...templateProps}
                    onLongPress={onLongPress ? (event) => onLongPress(item, event) : null}
                    ontap={(event) => onTap(item, event)}>
                    <mdbutton class="icon-btn" col={1} text={item.rightIcon} variant="text" ontap={(event) => onRightTap(item, event)} />
                </Row>
            {/snippet}
            {#snippet template_lefticon({ item })}
                <Row
                    {borderRadius}
                    columns="auto,*"
                    {fontSize}
                    fontWeight={rowFontWeight}
                    {item}
                    mainCol={1}
                    showBottomLine={rowBorders}
                    {subtitleProps}
                    {titleHolderProps}
                    {titleProps}
                    {...templateProps}
                    onLongPress={onLongPress ? (event) => onLongPress(item, event) : null}
                    ontap={(event) => onTap(item, event)}>
                    <label
                        col={0}
                        color={item.color || colorOnSurface}
                        fontFamily={$fonts.mdi}
                        fontSize={(item.iconFontSize || iconFontSize) * $fontScale}
                        paddingLeft="8"
                        text={item.icon}
                        verticalAlignment="center"
                        width={iconFontSize * 2} />
                </Row>
            {/snippet}
            {#snippet template_image({ item })}
                <Row
                    {borderRadius}
                    columns="auto,*"
                    {fontSize}
                    fontWeight={rowFontWeight}
                    iconFontSize={item.iconFontSize || iconFontSize}
                    {item}
                    mainCol={1}
                    showBottomLine={rowBorders}
                    {subtitleProps}
                    title={item.name}
                    {titleHolderProps}
                    {titleProps}
                    {...templateProps}
                    onLongPress={onLongPress ? (event) => onLongPress(item, event) : null}
                    ontap={(event) => onTap(item, event)}>
                    <image borderRadius={4} col={0} marginBottom={5} marginRight={10} marginTop={5} src={item.image} />
                </Row>
            {/snippet}
            {#snippet template_checkbox_image({ item })}
                <Row
                    {borderRadius}
                    columns="auto,*,auto"
                    {fontSize}
                    fontWeight={rowFontWeight}
                    iconFontSize={item.iconFontSize || iconFontSize}
                    {item}
                    mainCol={1}
                    showBottomLine={rowBorders}
                    {subtitleProps}
                    title={item.name}
                    {titleHolderProps}
                    {titleProps}
                    {...templateProps}
                    onLongPress={onLongPress ? (event) => onLongPress(item, event) : null}
                    ontap={(event) => onTap(item, event)}>
                    <checkbox
                        id="checkbox"
                        boxType={item.boxType}
                        checked={item.value}
                        col={item.boxType === 'circle' ? 0 : 2}
                        verticalAlignment="center"
                        oncheckedChange={(event) => onCheckedChanged(item, event)} />
                    <image borderRadius={4} col={2} marginBottom={5} marginRight={10 + (item.imageMargin ?? 0)} marginTop={5} src={item.image} stretch="aspectFit" width={item.imageWidth ?? 50} />
                </Row>
            {/snippet}
            {#snippet template_modernMenu({ item })}
                <gridlayout
                    class={modernMenuRowClass(item)}
                    columns="auto,*,auto"
                    rippleColor={colorPrimary}
                    ontap={(event) => onTap(item, event)}
                    use:conditionalEvent={{ condition: !!(item.onLongPress || onLongPress), event: 'longPress', callback: item.onLongPress || ((event) => onLongPress?.(item, event)) }}>
                    <!-- text icons ("mb") have an iconFontSize: drawn smaller -->
                    <label
                        class={item.iconFontSize ? 'modernMenuIcon modernMenuIconText' : 'modernMenuIcon'}
                        color={item.iconColor || item.color || colorOnSurface}
                        fontFamily={item.iconFontFamily || $fonts.mdi}
                        text={item.icon}
                        verticalAlignment="center"
                        visibility={item.icon ? 'visible' : 'collapse'} />
                    <stacklayout col={1} verticalAlignment="center">
                        <label class="modernMenuTitle modernEllipsis" color={item.color || colorOnSurface} text={item.title || item.name} />
                        <label class="modernSubtitle modernEllipsis" color={colorOnSurfaceVariant} text={item.subtitle} visibility={item.subtitle ? 'visible' : 'collapse'} />
                    </stacklayout>
                    <label
                        class="modernChip"
                        col={2}
                        marginLeft={8}
                        text={typeof item.rightValue === 'function' ? item.rightValue() : item.rightValue}
                        verticalAlignment="center"
                        visibility={item.rightValue ? 'visible' : 'collapse'} />
                </gridlayout>
            {/snippet}
            {#snippet template_modernChoice({ item })}
                <!-- popover menus have a fixed row height: no dialog padding -->
                <gridlayout class={modernMenuRowClass(item) + (isMenu ? '' : ' modernChoiceRow')} columns="auto,*,auto" rippleColor={colorPrimary} ontap={(event) => onCheckBox?.(item, true, event)}>
                    <label
                        class={item.value ? 'modernMenuIcon modernChoiceIconSelected' : 'modernMenuIcon modernChoiceIcon'}
                        color={item.value ? colorPrimary : colorOnSurfaceVariant}
                        text={item.value ? 'mdi-check-circle-outline' : 'mdi-circle-outline'}
                        verticalAlignment="center" />
                    <stacklayout col={1} verticalAlignment="center">
                        <label class={item.value ? 'modernMenuTitle modernStrong' : 'modernMenuTitle'} color={colorOnSurface} text={item.title || item.name} textWrap={true} />
                        <label class="modernSubtitle" color={colorOnSurfaceVariant} text={item.subtitle} textWrap={true} visibility={item.subtitle ? 'visible' : 'collapse'} />
                    </stacklayout>
                    <label
                        class="modernChip"
                        col={2}
                        marginLeft={8}
                        text={typeof item.rightValue === 'function' ? item.rightValue() : item.rightValue}
                        verticalAlignment="center"
                        visibility={item.rightValue ? 'visible' : 'collapse'} />
                </gridlayout>
            {/snippet}
            {#snippet template_modernCheck({ item })}
                <gridlayout class={modernMenuRowClass(item) + ' modernCheckRow'} columns="auto,*,auto" rippleColor={colorPrimary} ontap={(event) => onTap(item, event)}>
                    <label class="modernMenuIcon" color={item.iconColor || item.color || colorOnSurface} text={item.icon} verticalAlignment="center" visibility={item.icon ? 'visible' : 'collapse'} />
                    <stacklayout col={1} verticalAlignment="center">
                        <label class="modernMenuTitle" color={colorOnSurface} text={item.title || item.name} textWrap={true} />
                        <label class="modernSubtitle" color={colorOnSurfaceVariant} text={item.subtitle} textWrap={true} visibility={item.subtitle ? 'visible' : 'collapse'} />
                    </stacklayout>
                    <checkbox id="checkbox" checked={item.value} col={2} marginLeft={8} verticalAlignment="center" oncheckedChange={(event) => onCheckedChanged(item, event)} />
                </gridlayout>
            {/snippet}
            {#snippet template_modernSwitch({ item })}
                <gridlayout class={modernMenuRowClass(item) + ' modernSwitchRow'} columns="auto,*,auto" rippleColor={colorPrimary} ontap={(event) => onTap(item, event)}>
                    <label class="modernMenuIcon" color={colorOnSurface} text={item.icon} verticalAlignment="center" visibility={item.icon ? 'visible' : 'collapse'} />
                    <label class="modernMenuTitle" col={1} color={colorOnSurface} text={item.title || item.name} textWrap={true} verticalAlignment="center" />
                    <switch id="checkbox" checked={item.value} col={2} marginLeft={8} onloaded={styleModernSwitch} oncheckedChange={(event) => onCheckedChanged(item, event)} />
                </gridlayout>
            {/snippet}
            {#snippet template_slider({ item })}
                <SettingsSlider {...item} onChange={(value, event) => onChange?.(item, value, event)} />
            {/snippet}
            {#snippet children({ item })}
                <Row
                    {borderRadius}
                    {fontSize}
                    fontWeight={rowFontWeight}
                    iconFontSize={item.iconFontSize || iconFontSize}
                    {item}
                    showBottomLine={rowBorders}
                    {subtitleProps}
                    {titleHolderProps}
                    {titleProps}
                    {...templateProps}
                    onLongPress={onLongPress ? (event) => onLongPress(item, event) : null}
                    onrightTap={(event) => onRightTap(item, event)}
                    ontap={(event) => onTap(item, event)} />
            {/snippet}
        </CollectionViewList>
    </gridlayout>
</gesturerootview>
