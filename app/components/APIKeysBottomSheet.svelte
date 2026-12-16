<script lang="ts">
    import { closeBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte5';
    import { debounce } from '@nativescript/core/utils';
    import { untrack } from 'svelte';
    import { l, lc } from '~/helpers/locale';
    import { MaptilerProvider } from '~/services/providers/maptiler';
    import type { ProviderType } from '~/services/providers/weather';
    import { getProviderClass } from '~/services/providers/weatherproviderfactory';
    import { openLink } from '~/utils/ui';

    const { provider }: { provider: ProviderType } = $props();
    const providerClass = $derived(provider === 'maptiler' ? MaptilerProvider : getProviderClass(provider));
    let apiKey = $state(untrack(() => providerClass.getApiKey()));
    const canClose = $derived(!!apiKey && apiKey.length > 0);

    function openWebsite() {
        openLink(providerClass.getUrl());
    }

    function save() {
        providerClass.setApiKey(apiKey);
        closeBottomSheet(true);
    }

    const onKeyChange = debounce((event: { value: string }) => {
        apiKey = event.value;
    }, 1000);
</script>

<gesturerootview rows="auto">
    <stacklayout iosIgnoreSafeArea={true} padding="10">
        <label fontSize={17} text={lc(`provider.${provider}`) + ': ' + l('api_key_required')} textWrap={true} />
        <label text={providerClass.getApiKeyDescription()} textWrap={true} />
        <gridlayout columns="auto,*, auto" marginTop={5} rows="auto">
            <!-- <image width={100} src="https://openweathermap.org/themes/openweathermap/assets/img/logo_white_cropped.png" marginRight="10"/> -->
            <textfield col={1} hint={l('api_key')} placeholder={l('api_key')} text={apiKey} ontextChange={onKeyChange} />
            <mdbutton class="icon-btn" col={2} text="mdi-open-in-app" variant="text" ontap={openWebsite} />
        </gridlayout>
        <stacklayout horizontalAlignment="right" marginTop={15} orientation="horizontal">
            <mdbutton text={l('save')} variant="text" visibility={canClose ? 'visible' : 'collapse'} ontap={save} />
        </stacklayout>
    </stacklayout>
</gesturerootview>
