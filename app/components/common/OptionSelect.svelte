<script module lang="ts">
    import type { Canvas, CanvasView } from '@nativescript-community/ui-canvas';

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
    import SharedOptionSelect from '@shared/components/OptionSelect.svelte';
    import { conditionalEvent } from '@shared/utils/svelte/ui';
    import type { ComponentProps } from 'svelte';
    import ListItem from '~/components/common/ListItem.svelte';
    import ListItemAutoSize from '~/components/common/ListItemAutoSize.svelte';
    import SettingsSlider from '~/components/settings/SettingsSlider.svelte';
    import { styleModernSwitch } from '~/utils/ui/modernSwitch';
    import { accentFontWeight, colors, designStyle, fontScale, fonts } from '~/variables';

    interface Props extends ComponentProps<typeof SharedOptionSelect> {
        // the modern title uses the accent weight unless this is set (native iOS alerts have bold titles)
        titleFontWeight?: string;
        onChange?: (item, value, e) => void;
        isMenu?: boolean;
    }
    type TemplateCell = { item: OptionType; index: number };

    const {
        autoSizeListItem = false,
        component: componentProp = null,
        fontWeight = 'bold',
        iconFontSize = 24,
        isMenu = false,
        onChange = null,
        onCheckBox = null,
        onLongPress = null,
        onlyOneSelected = false,
        showBorders = false,
        switchProps = {},
        templates = {},
        titleFontWeight = null,
        ...rest
    }: Props = $props();

    let select: ReturnType<typeof SharedOptionSelect> = $state.raw();

    const { colorOnSurface, colorOnSurfaceVariant, colorPrimary } = $derived($colors);
    // modern: regular row titles separated by hairlines, the title in the accent weight
    const modern = $derived($designStyle === 'modern');
    const rowFontWeight = $derived(modern ? 'normal' : fontWeight);
    // popover menus only separate their groups (item.groupStart), dialog and sheet lists separate all rows
    const rowBorders = $derived((modern && !isMenu) || showBorders);

    // modern popover menus: icon, title and value chip rows separated by full width lines (app/_modern.scss)
    function modernMenuRowClass(index: number, item: OptionType) {
        return 'modernMenuRow' + (index === 0 ? ' modernMenuFirst' : item.groupStart ? ' modernMenuGroupStart' : '');
    }
    function itemTemplateSelector(item: OptionType, defaultTemplate: string) {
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
        return defaultTemplate;
    }
</script>

{#snippet modernHeader({ title }: { title: string })}
    <label fontSize={18 * $fontScale} fontWeight={titleFontWeight ?? $accentFontWeight} margin="16 18 6 18" text={title} />
{/snippet}
{#snippet lefticon({ item }: { item: OptionType })}
    <label
        col={0}
        color={item.color || colorOnSurface}
        fontFamily={$fonts.mdi}
        fontSize={(item.iconFontSize || iconFontSize) * $fontScale}
        paddingLeft="8"
        text={item.icon}
        verticalAlignment="center"
        width={iconFontSize * 2} />
{/snippet}
{#snippet template_modernMenu({ item, index }: TemplateCell)}
    <gridlayout
        class={modernMenuRowClass(index, item)}
        columns="auto,*,auto"
        rippleColor={colorPrimary}
        ontap={(event) => select.onTap(item, event)}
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
{#snippet template_modernChoice({ item, index }: TemplateCell)}
    <!-- popover menus have a fixed row height: no dialog padding -->
    <gridlayout class={modernMenuRowClass(index, item) + (isMenu ? '' : ' modernChoiceRow')} columns="auto,*,auto" rippleColor={colorPrimary} ontap={(event) => onCheckBox?.(item, true, event)}>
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
{#snippet template_modernCheck({ item, index }: TemplateCell)}
    <gridlayout class={modernMenuRowClass(index, item) + ' modernCheckRow'} columns="auto,*,auto" rippleColor={colorPrimary} ontap={(event) => select.onTap(item, event)}>
        <label class="modernMenuIcon" color={item.iconColor || item.color || colorOnSurface} text={item.icon} verticalAlignment="center" visibility={item.icon ? 'visible' : 'collapse'} />
        <stacklayout col={1} verticalAlignment="center">
            <label class="modernMenuTitle" color={colorOnSurface} text={item.title || item.name} textWrap={true} />
            <label class="modernSubtitle" color={colorOnSurfaceVariant} text={item.subtitle} textWrap={true} visibility={item.subtitle ? 'visible' : 'collapse'} />
        </stacklayout>
        <checkbox id="checkbox" checked={item.value} col={2} marginLeft={8} verticalAlignment="center" oncheckedChange={(event) => select.onCheckedChanged(item, event)} />
    </gridlayout>
{/snippet}
{#snippet template_modernSwitch({ item, index }: TemplateCell)}
    <gridlayout class={modernMenuRowClass(index, item) + ' modernSwitchRow'} columns="auto,*,auto" rippleColor={colorPrimary} ontap={(event) => select.onTap(item, event)}>
        <label class="modernMenuIcon" color={colorOnSurface} text={item.icon} verticalAlignment="center" visibility={item.icon ? 'visible' : 'collapse'} />
        <label class="modernMenuTitle" col={1} color={colorOnSurface} text={item.title || item.name} textWrap={true} verticalAlignment="center" />
        <switch id="checkbox" checked={item.value} col={2} marginLeft={8} onloaded={styleModernSwitch} oncheckedChange={(event) => select.onCheckedChanged(item, event)} />
    </gridlayout>
{/snippet}
{#snippet template_slider({ item }: TemplateCell)}
    <SettingsSlider {...item} onChange={(value, event) => onChange?.(item, value, event)} />
{/snippet}

<!-- popovers and dialogs are separate root views: they do not inherit the root font -->
<SharedOptionSelect
    bind:this={select}
    {...rest}
    {autoSizeListItem}
    component={componentProp ?? (autoSizeListItem ? ListItemAutoSize : ListItem)}
    filterProps={modern ? { margin: '6 14 4 14' } : {}}
    fontWeight={rowFontWeight}
    header={modern ? modernHeader : undefined}
    {iconFontSize}
    {itemTemplateSelector}
    {lefticon}
    {onCheckBox}
    {onLongPress}
    {onlyOneSelected}
    rootProps={{ class: modern ? 'ns-modern' : '' }}
    showBorders={rowBorders}
    switchProps={{ onloaded: styleModernSwitch, ...switchProps }}
    templates={{ template_slider, template_modernMenu, template_modernChoice, template_modernCheck, template_modernSwitch, ...templates }} />
