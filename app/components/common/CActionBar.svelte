<script lang="ts">
    import { Frame } from '@nativescript/core/ui/frame';
    import { closeModal, goBack } from '@shared/utils/svelte/ui';
    import type { Snippet } from 'svelte';
    import { onMount } from 'svelte';
    import { actionBarHeight, fontScale, windowInset } from '~/variables';

    interface Props {
        title?: string;
        height?: number;
        showMenuIcon?: boolean;
        canGoBack?: boolean;
        modalWindow?: boolean;
        disableBackButton?: boolean;
        onMenuIcon?: () => void;
        titleProps?: object;
        children?: Snippet;
        subtitle?: Snippet;
        subtitle2?: Snippet;
        center?: Snippet;
        left?: Snippet;
        bottom?: Snippet;
        [key: string]: any;
    }
    const {
        bottom,
        canGoBack: canGoBackProp = false,
        center,
        children,
        disableBackButton = false,
        height = null,
        left,
        modalWindow = false,
        onMenuIcon = null,
        showMenuIcon = false,
        subtitle,
        subtitle2,
        title = null,
        titleProps,
        ...rest
    }: Props = $props();
    let hasHistory = $state(false);
    const canGoBack = $derived(hasHistory || canGoBackProp);

    onMount(() => {
        const frame = Frame.topmost();
        hasHistory = frame?.canGoBack() || !!frame?.currentEntry;
    });
    function onMenuIconBtn() {
        if (onMenuIcon) {
            onMenuIcon();
        } else if (modalWindow) {
            closeModal(undefined);
        } else {
            const frame = Frame.topmost();
            // this means the frame is animating
            // doing goBack would mean boing back up 2 levels because
            // the animating context is not yet in the backStack
            if (frame['_executingContext']) {
                return;
            }
            goBack();
        }
    }
    const menuIcon = $derived(modalWindow ? 'mdi-close' : canGoBack ? (__IOS__ ? 'mdi-chevron-left' : 'mdi-arrow-left') : 'mdi-menu');
    const menuIconVisibility = $derived(((canGoBack || modalWindow) && !disableBackButton) || showMenuIcon ? 'visible' : 'collapse');
</script>

<gridlayout class="actionBar" android:marginTop={$windowInset.top} columns="auto,*,auto" rows={`${height || $actionBarHeight},auto`} ontap={() => {}} {...rest}>
    <label
        id="actionBarTitle"
        class="actionBarTitle"
        autoFontSize={true}
        col={1}
        maxFontSize={20 * $fontScale}
        maxLines={2}
        minFontSize={12 * $fontScale}
        text={title || ''}
        textAlignment="left"
        verticalTextAlignment="center"
        visibility={!!title ? 'visible' : 'hidden'}
        {...titleProps}>
        {@render subtitle?.()}
        {@render subtitle2?.()}
    </label>
    {@render center?.()}
    <stacklayout orientation="horizontal">
        <mdbutton class="actionBarButton" text={menuIcon} variant="text" visibility={menuIconVisibility} ontap={onMenuIconBtn} />
        {@render left?.()}
    </stacklayout>
    <stacklayout col={2} orientation="horizontal">
        {@render children?.()}
    </stacklayout>
    {@render bottom?.()}
</gridlayout>
