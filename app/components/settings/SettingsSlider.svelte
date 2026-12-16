<script lang="ts">
    import { colors, designStyle, fonts } from '~/variables';
    import { styleModernSlider } from '~/utils/ui/modernSlider';

    interface Props {
        icon?: string;
        title?: string;
        subtitle?: string;
        min?: number;
        max?: number;
        step?: number;
        value?: number;
        defaultValue?: number;
        onChange?: (value: number, event?) => void;
        formatter?: (value: number) => string;
        valueFormatter?: (value: number) => string;
        [key: string]: any;
    }
    // value follows the slider: the page that owns it hears about it through onChange
    let {
        icon = null,
        title = null,
        subtitle = null,
        min = 0,
        max = 1,
        step = null,
        value = 0,
        defaultValue = 0,
        onChange = null,
        formatter = (item) => item + '',
        valueFormatter = (item) => item.toFixed(1),
        ...rest
    }: Props = $props();
    const { colorOnSurface, colorOnSurfaceVariant, colorPrimary, colorSecondary } = $derived($colors);
    const actualValue = $derived(value ?? defaultValue);
    function onValueChange(event: { value: number }) {
        value = event.value;
        onChange?.(event.value, event);
    }
</script>

<!-- modern: icon, title and value on one line, a thin accent slider below (colors from app/_modern.scss) -->
{#if $designStyle === 'modern'}
    <gridlayout {...rest} class="modernSliderRow" columns="auto,*,auto" rows="auto,auto,auto">
        <label class="modernMenuIcon" text={icon} verticalAlignment="center" visibility={icon ? 'visible' : 'collapse'} />
        <label class="modernMenuTitle" col={1} text={title} textWrap={true} verticalAlignment="center" />
        <label class="modernSubtitle" col={1} row={1} text={subtitle} visibility={subtitle && subtitle.length > 0 ? 'visible' : 'collapse'} />
        <label class="modernMenuTitle modernStrong" col={2} marginLeft={8} text={valueFormatter(actualValue)} verticalAlignment="center" />
        <slider colSpan={3} maxValue={max} minValue={min} row={2} android:stepSize={step} value={actualValue} onloaded={styleModernSlider} onvalueChange={onValueChange} />
    </gridlayout>
{:else}
    <gridlayout {...rest} columns="auto,*,auto" padding="10 10 10 10" rows="auto,auto,auto">
        <!-- <canvasview bind:this={canvas} on:draw={onDraw} /> -->

        <label color={colorOnSurface} fontFamily={$fonts.mdi} fontSize={24} text={icon} verticalTextAlignment="center" visibility={icon ? 'visible' : 'collapse'} />
        <label col={1} color={colorOnSurface} fontSize={15} paddingLeft={10} text={title} textWrap={true} verticalTextAlignment="center" />
        <label
            col={1}
            color={colorOnSurfaceVariant}
            fontSize={14}
            paddingLeft={10}
            row={1}
            text={subtitle}
            verticalTextAlignment="center"
            visibility={subtitle && subtitle.length > 0 ? 'visible' : 'collapse'} />
        <label col={2} color={colorOnSurface} fontSize={15} text={valueFormatter(actualValue)} textAlignment="right" verticalTextAlignment="center" ios:margin={4} />
        <label col={2} color={colorOnSurface} fontSize={15} row={2} text={formatter(max)} textAlignment="right" verticalTextAlignment="center" />
        <label color={colorOnSurface} fontSize={15} row={2} text={formatter(min)} verticalTextAlignment="center" />
        <slider
            col={1}
            color={actualValue === defaultValue ? colorSecondary : colorPrimary}
            maxValue={max}
            minValue={min}
            row={2}
            android:stepSize={step}
            ios:margin={10}
            trackBackgroundColor="#aaaaaa88"
            value={actualValue}
            verticalAlignment="bottom"
            onvalueChange={onValueChange} />
    </gridlayout>
{/if}
