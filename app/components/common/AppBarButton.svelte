<script lang="ts">
    // `icon` is a mdi name: the build replaces it by its glyph. A font icon takes its size and color from the css of the item
    const { class: className = '', icon, position = 'right', ...rest }: { class?: string; icon: string; position?: 'left' | 'right'; [key: string]: any } = $props();
</script>

<!-- the dotted attributes are not in the element typings -->
<appBarItem {...{ 'android.position': 'actionBar', 'ios.position': position }} class={'mdi appBarIcon ' + className} icon={'font://' + icon} {...rest} />
