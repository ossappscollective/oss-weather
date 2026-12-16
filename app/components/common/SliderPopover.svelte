<script lang="ts">
    import PopoverBackgroundView from '~/components/common/PopoverBackgroundView.svelte';
    import SettingsSlider from '~/components/settings/SettingsSlider.svelte';

    interface Props {
        icon?: string;
        title?: string;
        min?: number;
        max?: number;
        step?: number;
        value?: number;
        onChange?: (value: number, event?) => void;
        formatter?: (value: number) => string;
        valueFormatter?: (value: number) => string;
        [key: string]: any;
    }
    const { icon = null, title = null, min = 0, max = 1, step = 0.01, value = 0, onChange = null, formatter = (item) => item + '', valueFormatter = (item) => item.toFixed(1), ...rest }: Props = $props();
</script>

<PopoverBackgroundView rows="auto" {...rest}>
    <SettingsSlider {formatter} {icon} {max} {min} {onChange} {step} {title} {value} {valueFormatter} />
</PopoverBackgroundView>
