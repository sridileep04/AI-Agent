import { MessagesAnnotation, StateGraph } from '@langchain/langgraph';
import { ChatGroq } from '@langchain/groq';
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { TavilySearch } from '@langchain/tavily';
import { MemorySaver } from '@langchain/langgraph';

const checkpointer = new MemorySaver();

const tool = new TavilySearch({
    maxResults: 3,
});

const groqCompatibleTool = {
    ...tool,
    schema: tool.schema.omit({
        timeRange: true,
        includeDomains: true,
        excludeDomains: true
    })
};

const tools = [groqCompatibleTool]; // CHANGE: Use the filtered tool
const toolNode = new ToolNode([tool]);
// const tools = [tool]
// const toolNode = new ToolNode(tools);

const llm = new ChatGroq({
    model: 'llama-3.3-70b-versatile',
    temperature: 0,
    maxRetries: 2
}).bindTools(tools);

async function callModel(state) {
    // Only send the last 10 messages to keep token usage low
    const recentMessages = state.messages.slice(-10);
    const response = await llm.invoke(recentMessages);
    return { messages: [response] };
}
function shouldContinue(state) {
    const lastMessage = state.messages[state.messages.length - 1];
    if (lastMessage.tool_calls.length > 0) {
        return 'tools';
    }
    return '__end__';
}
const workFlow = new StateGraph(MessagesAnnotation)
    .addNode('agent', callModel)
    .addNode('tools', toolNode)
    .addEdge('__start__', 'agent')
    .addEdge('tools', 'agent')
    .addConditionalEdges('agent', shouldContinue, {
        'tools': 'tools',
        '__end__': '__end__'
    });

//Compile the graph
const app = workFlow.compile({ checkpointer });

export async function chat(message, thread_id) {
    const finalState = await app.invoke({
        messages: [
            {
                role: 'user',
                content: message
            }
        ]
    }, { configurable: { thread_id: thread_id } });
    const lastMessage = finalState.messages[finalState.messages.length - 1].content;
    return lastMessage;

}